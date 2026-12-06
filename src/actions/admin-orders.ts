'use server';

import { randomInt } from 'node:crypto';
import { refresh, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { CATALOG_TAG } from '@/lib/catalog';
import { db } from '@/lib/db';
import { formatMoney, parseMoney } from '@/lib/money';
import { moveStock } from '@/lib/inventory';
import { restockOrder } from '@/lib/orders';
import type { Courier } from '@/lib/courier-meta';
import { enabledCouriers } from '@/lib/couriers/routing';
import { bookOrder } from '@/lib/couriers/shipments';
import type { FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);
const ids = z.array(id).min(1).max(200);

/** Placeholder consignment id for orders sent without a connected courier (own rider, walk-in pickup). */
function tracking() {
  return `EL${Array.from({ length: 10 }, () => '0123456789'[randomInt(10)]).join('')}`;
}

export type FulfilResult = { ok: boolean; count: number; booked: Partial<Record<Courier, number>>; failed: string[] };

/**
 * Fulfils unfulfilled orders. With couriers switched on, each order is booked with the courier its
 * routing rule picks and takes the real consignment number; any that can't be booked stay unfulfilled
 * and are listed in failed. mode 'manual' (or no courier switched on) fulfils without a courier.
 */
export async function fulfilOrders(orderIds: string[], mode: 'auto' | 'manual' = 'auto'): Promise<FulfilResult> {
  const admin = await requireAdmin();
  const parsed = ids.safeParse(orderIds);
  const none: FulfilResult = { ok: false, count: 0, booked: {}, failed: [] };
  if (!parsed.success) return none;
  const orders = await db.order.findMany({ where: { id: { in: parsed.data }, status: 'unfulfilled' }, select: { id: true, trackingNumber: true }, orderBy: { createdAt: 'asc' } });

  if (mode === 'auto' && (await enabledCouriers()).size) {
    const out: FulfilResult = { ok: true, count: 0, booked: {}, failed: [] };
    // One at a time, oldest first, so percentage splits count each booking before the next.
    for (const o of orders) {
      const r = await bookOrder(o.id, 'auto', admin.name);
      if (r.ok) {
        out.count++;
        out.booked[r.courier] = (out.booked[r.courier] ?? 0) + 1;
      } else out.failed.push(r.message);
    }
    refresh();
    return out;
  }

  const now = new Date();
  await db.$transaction(
    orders.flatMap((o) => {
      const t = o.trackingNumber || tracking();
      return [
        db.order.update({ where: { id: o.id }, data: { status: 'fulfilled', fulfilledAt: now, trackingNumber: t } }),
        db.orderEvent.create({ data: { orderId: o.id, kind: 'fulfilled', author: admin.name, message: `Fulfilled without a courier booking · reference ${t}` } }),
      ];
    }),
  );
  refresh();
  return { ok: true, count: orders.length, booked: {}, failed: [] };
}

export async function markDelivered(orderId: string) {
  const admin = await requireAdmin();
  if (!id.safeParse(orderId).success) return;
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o || o.status !== 'fulfilled') return;
  const now = new Date();
  const collect = o.paymentType === 'cod' && o.paymentStatus === 'pending';
  await db.$transaction([
    db.order.update({
      where: { id: o.id },
      data: { status: 'delivered', deliveredAt: now, ...(collect ? { paymentStatus: 'paid', paidAt: now } : {}) },
    }),
    db.orderEvent.create({ data: { orderId: o.id, kind: 'delivered', author: admin.name, message: 'Marked as delivered', createdAt: now } }),
    ...(collect
      ? [db.orderEvent.create({ data: { orderId: o.id, kind: 'payment', author: admin.name, message: `Cash collected by the courier · ${formatMoney(o.total)}`, createdAt: new Date(now.getTime() + 1) } })]
      : []),
  ]);
  refresh();
}

export async function cancelOrder(orderId: string) {
  const admin = await requireAdmin();
  if (!id.safeParse(orderId).success) return;
  await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o || o.status !== 'unfulfilled') return;
    await restockOrder(tx, o.id, admin.name);
    const refundable = o.total - o.refundedTotal;
    const wasPaid = o.paymentStatus !== 'pending';
    await tx.order.update({
      where: { id: o.id },
      data: wasPaid
        ? { status: 'cancelled', cancelledAt: new Date(), paymentStatus: 'refunded', refundedTotal: o.total }
        : { status: 'cancelled', cancelledAt: new Date(), paymentStatus: 'voided' },
    });
    await tx.orderEvent.createMany({
      data: [
        { orderId: o.id, kind: 'cancelled', author: admin.name, message: 'Order cancelled · stock returned to inventory' },
        wasPaid
          ? { orderId: o.id, kind: 'refund', author: admin.name, message: `Refunded ${formatMoney(refundable)} to ${o.paymentMethod}` }
          : { orderId: o.id, kind: 'payment', author: admin.name, message: 'Cash on delivery cancelled · nothing to collect' },
      ],
    });
  });
  revalidateTag(CATALOG_TAG, 'max');
  refresh();
}

export async function refundOrder(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!id.safeParse(orderId).success) return { message: 'Order not found.' };
  const amount = parseMoney(String(formData.get('amount') ?? ''));
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 200);
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o) return { message: 'Order not found.' };
  if (o.paymentStatus === 'pending' || o.paymentStatus === 'voided') return { message: 'Nothing has been paid on this order yet, so there is nothing to refund.' };
  const max = o.total - o.refundedTotal;
  if (amount == null || amount <= 0) return { errors: { amount: 'Enter an amount' } };
  if (amount > max) return { errors: { amount: `You can refund up to ${formatMoney(max)}` } };
  const refunded = o.refundedTotal + amount;
  await db.$transaction([
    db.order.update({
      where: { id: o.id },
      data: { refundedTotal: refunded, paymentStatus: refunded >= o.total ? 'refunded' : 'partially_refunded' },
    }),
    db.orderEvent.create({
      data: { orderId: o.id, kind: 'refund', author: admin.name, message: `Refunded ${formatMoney(amount)}${reason ? ` · ${reason}` : ''}` },
    }),
  ]);
  refresh();
  return { ok: true, message: `Refunded ${formatMoney(amount)}.` };
}

export async function addOrderNote(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const body = String(formData.get('note') ?? '').trim().slice(0, 1000);
  if (!id.safeParse(orderId).success || !body) return { errors: { note: 'Write a note first' } };
  await db.orderEvent.create({ data: { orderId, kind: 'note', author: admin.name, message: body } });
  refresh();
  return { ok: true };
}

export async function setTrackingNumber(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const t = String(formData.get('tracking') ?? '').trim().toUpperCase();
  if (!id.safeParse(orderId).success) return { message: 'Order not found.' };
  if (!/^[A-Z0-9-]{6,40}$/.test(t)) return { errors: { tracking: 'Use 6–40 letters and numbers' } };
  await db.$transaction([
    db.order.update({ where: { id: orderId }, data: { trackingNumber: t } }),
    db.orderEvent.create({ data: { orderId, kind: 'note', author: admin.name, message: `Tracking number set to ${t}` } }),
  ]);
  refresh();
  return { ok: true, message: 'Tracking number saved.' };
}

/** Moves a return through received → refunded (restocking and refunding), or rejects it. */
export async function updateReturn(returnId: string, status: 'received' | 'refunded' | 'rejected') {
  const admin = await requireAdmin();
  if (!id.safeParse(returnId).success || !['received', 'refunded', 'rejected'].includes(status)) return;
  await db.$transaction(async (tx) => {
    const r = await tx.returnRequest.findUnique({ where: { id: returnId }, include: { order: true } });
    if (!r || r.status === 'refunded' || r.status === 'rejected') return;
    if (status === 'refunded') {
      const items = JSON.parse(r.items) as { orderItemId: string; quantity: number }[];
      for (const it of items) {
        const oi = await tx.orderItem.update({ where: { id: it.orderItemId }, data: { returnedQty: { increment: it.quantity } } });
        if (oi.variantId) await moveStock(tx, { variantId: oi.variantId, change: it.quantity, reason: 'return', reference: r.order.number, author: admin.name });
      }
      const amount = Math.min(r.refundAmount, r.order.total - r.order.refundedTotal);
      const refunded = r.order.refundedTotal + amount;
      await tx.order.update({
        where: { id: r.orderId },
        data: { refundedTotal: refunded, paymentStatus: refunded >= r.order.total ? 'refunded' : 'partially_refunded' },
      });
      await tx.orderEvent.create({
        data: { orderId: r.orderId, kind: 'refund', author: admin.name, message: `Return refunded · ${formatMoney(amount)} · items restocked` },
      });
    } else {
      await tx.orderEvent.create({
        data: { orderId: r.orderId, kind: 'return', author: admin.name, message: status === 'received' ? 'Return received at the studio' : 'Return declined' },
      });
    }
    await tx.returnRequest.update({ where: { id: r.id }, data: { status } });
  });
  if (status === 'refunded') revalidateTag(CATALOG_TAG, 'max');
  refresh();
}
