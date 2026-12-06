import 'server-only';
import type { Shipment } from '@prisma/client';
import { revalidateTag } from 'next/cache';
import { CATALOG_TAG } from '@/lib/catalog';
import { COURIER_LABELS, CAN_CANCEL, FINAL_SHIPMENT, isCourier, type Courier } from '@/lib/courier-meta';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { restockOrder } from '@/lib/orders';
import { getSettingsFresh } from '@/lib/settings';
import { CourierError, localMobile, withAccount } from './core';
import { CLIENTS } from './index';
import { enabledCouriers, getCourierConfig, routeOrder } from './routing';
import { PICKED_UP, moves, normalizeStatus, prettyStatus, type ShipmentState } from './status';

// The life of a booking: book an order with a courier (which fulfils it), fold the courier's status
// updates back into the order (delivered and paid, or returned and restocked), and cancel before pickup.

export type BookOutcome = { ok: true; courier: Courier; tracking: string } | { ok: false; message: string; noCourier?: boolean };

// Orders being booked right now in this process (the store runs as one process): a double click or
// two people booking the same order at once must not make two parcels.
const booking = new Set<string>();

/**
 * Books one unfulfilled order. choice 'auto' follows the routing rules; a courier name overrides them.
 * On success the order is fulfilled with the courier's consignment as its tracking number.
 */
export async function bookOrder(orderId: string, choice: Courier | 'auto', author: string): Promise<BookOutcome> {
  if (booking.has(orderId)) return { ok: false, message: 'This order is already being booked.' };
  booking.add(orderId);
  try {
    return await book(orderId, choice, author);
  } finally {
    booking.delete(orderId);
  }
}

async function book(orderId: string, choice: Courier | 'auto', author: string): Promise<BookOutcome> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true, shipments: { select: { courier: true, active: true } } } });
  if (!order) return { ok: false, message: 'Order not found.' };
  if (order.status !== 'unfulfilled') return { ok: false, message: `${order.number} is already ${order.status}.` };
  if (order.shipments.some((s) => s.active)) return { ok: false, message: `${order.number} is already booked with a courier.` };
  if (!order.shipPhone) return { ok: false, message: `${order.number} has no mobile number for the courier.` };

  if (choice !== 'auto' && !(await enabledCouriers()).has(choice)) return { ok: false, message: `${COURIER_LABELS[choice]} is switched off. Switch it on in Couriers first.` };
  const route = choice === 'auto' ? await routeOrder(order) : { courier: choice, ruleId: null, reason: `Chosen by ${author}` };
  if (!route.courier) return { ok: false, message: `${order.number}: ${route.reason}.`, noCourier: true };
  const courier = route.courier;

  const [cfg, settings] = await Promise.all([getCourierConfig(), getSettingsFresh()]);
  const units = order.items.reduce((n, i) => n + i.quantity, 0);
  const tries = order.shipments.filter((s) => s.courier === courier).length;
  const invoice = tries ? `${order.number}-${tries + 1}` : order.number;
  const cod = order.paymentType === 'cod' && order.paymentStatus === 'pending' ? Math.round((order.total - order.refundedTotal) / 100) : 0;
  const description = order.items.map((i) => `${i.quantity} × ${i.name} (${i.size})`).join(', ');

  let booked;
  try {
    booked = await withAccount(courier, (ctx) =>
      CLIENTS[courier].book(ctx, {
        invoice,
        name: order.shipName,
        phone: localMobile(order.shipPhone),
        address: [order.shipLine1, order.shipLine2, order.shipCity, order.shipRegion].map((s) => s.trim()).filter(Boolean).join(', '),
        area: order.shipCity,
        district: order.shipRegion,
        cod,
        note: `${settings.storeName} order ${order.number}${order.shippingMethod === 'express' ? ' · express' : ''}`,
        description,
        quantity: units,
        grams: units * cfg.pieceGrams,
        express: order.shippingMethod === 'express',
      }),
    );
  } catch (e) {
    const message = e instanceof CourierError ? e.message : 'The courier didn’t answer as expected.';
    if (!(e instanceof CourierError)) console.error('[courier] book failed', courier, order.number, e);
    return { ok: false, message: `${order.number}: ${message}` };
  }

  const tracking = (booked.trackingCode || booked.consignmentId).toUpperCase();
  const now = new Date();
  await db.$transaction([
    db.shipment.create({
      data: {
        orderId: order.id,
        courier,
        ruleId: route.ruleId,
        reason: route.reason,
        status: normalizeStatus(courier, booked.status) === 'in_transit' ? 'in_transit' : 'booked',
        courierStatus: booked.status,
        consignmentId: booked.consignmentId,
        trackingCode: booked.trackingCode,
        invoice,
        codAmount: cod * 100,
        deliveryFee: booked.fee != null ? Math.round(booked.fee * 100) : null,
        author,
        syncedAt: now,
      },
    }),
    db.order.update({ where: { id: order.id }, data: { status: 'fulfilled', fulfilledAt: now, trackingNumber: tracking } }),
    db.orderEvent.create({
      data: {
        orderId: order.id,
        kind: 'fulfilled',
        author,
        createdAt: now,
        message: `Booked with ${COURIER_LABELS[courier]} · consignment ${tracking}${cod ? ` · ${formatMoney(cod * 100)} to collect` : ''} · ${route.reason}`,
      },
    }),
  ]);
  return { ok: true, courier, tracking };
}

type Extra = { collected?: number | null; fee?: number | null };

/**
 * Applies a courier status to a booking and, when it changes where the parcel is, to the order:
 * delivered (cash collected for COD), returned (stock back, COD voided), or cancelled before pickup
 * (the order goes back to Unfulfilled to be sent again).
 */
export async function applyStatus(shipment: Shipment, raw: string, extra: Extra = {}, via: 'webhook' | 'sync' = 'sync'): Promise<boolean> {
  const label = COURIER_LABELS[shipment.courier as Courier] ?? shipment.courier;
  const now = new Date();
  let next = normalizeStatus(shipment.courier, raw);
  const current = shipment.status as ShipmentState;
  // A cancellation after pickup is a return; a "return" of a parcel never picked up is a cancelled booking.
  if (next === 'cancelled' && shipment.pickedAt) next = 'returned';
  if (next === 'returned' && !shipment.pickedAt && current === 'booked') next = 'cancelled';

  const base = {
    courierStatus: raw ? raw.slice(0, 80) : shipment.courierStatus,
    syncedAt: now,
    ...(extra.collected != null ? { collected: Math.round(extra.collected * 100) } : {}),
    ...(extra.fee != null ? { deliveryFee: Math.round(extra.fee * 100) } : {}),
  };
  if (!next || !moves(current, next)) {
    await db.shipment.update({ where: { id: shipment.id }, data: base });
    return false;
  }

  const firstPickup = PICKED_UP.includes(next) && !shipment.pickedAt;
  let restocked = false;
  let applied = false;
  await db.$transaction(async (tx) => {
    // Compare-and-set: if a webhook and a sync bring the same news at once, only the first applies it.
    const moved = await tx.shipment.updateMany({
      where: { id: shipment.id, status: shipment.status },
      data: { ...base, status: next, ...(firstPickup ? { pickedAt: now } : {}), ...(next === 'cancelled' ? { active: false } : {}) },
    });
    if (!moved.count) return;
    applied = true;
    if (!shipment.active) return;
    const o = await tx.order.findUnique({ where: { id: shipment.orderId } });
    if (!o) return;
    const say = (kind: string, message: string, at = now) => tx.orderEvent.create({ data: { orderId: o.id, kind, author: label, message, createdAt: at } });
    const said = prettyStatus(raw);

    if (firstPickup && next !== 'delivered' && next !== 'returned') await say('courier', `Picked up by ${label}`);
    if (next === 'hold') await say('courier', `On hold with ${label}${said ? ` · ${said}` : ''}`);
    if (next === 'returning') await say('courier', `${label} is bringing the parcel back${said ? ` · ${said}` : ''}`);

    if (next === 'delivered' && o.status === 'fulfilled') {
      const collect = o.paymentType === 'cod' && o.paymentStatus === 'pending';
      await tx.order.update({ where: { id: o.id }, data: { status: 'delivered', deliveredAt: now, ...(collect ? { paymentStatus: 'paid', paidAt: now } : {}) } });
      await say('delivered', `Delivered by ${label}`);
      if (collect) await say('payment', `Cash collected by ${label} · ${formatMoney(extra.collected != null ? Math.round(extra.collected * 100) : o.total - o.refundedTotal)}`, new Date(now.getTime() + 1));
    }
    if (next === 'partial') {
      await say(
        'courier',
        `${label} delivered part of the parcel${extra.collected != null ? ` and collected ${formatMoney(Math.round(extra.collected * 100))}` : ''}. Check what came back, then refund or restock it from Returns.`,
      );
    }
    if (next === 'returned' && (o.status === 'fulfilled' || o.status === 'unfulfilled')) {
      await restockOrder(tx, o.id, label);
      restocked = true;
      if (o.paymentType === 'cod' && o.paymentStatus === 'pending') {
        await tx.order.update({ where: { id: o.id }, data: { status: 'cancelled', cancelledAt: now, paymentStatus: 'voided' } });
        await say('cancelled', `Returned by ${label} · the customer didn’t take the parcel · stock returned to inventory`);
      } else {
        await say('return', `Returned by ${label} · stock returned to inventory. The customer paid ${o.paymentMethod}: refund them from Payment.`);
      }
    }
    if (next === 'cancelled' && o.status === 'fulfilled') {
      await tx.order.update({ where: { id: o.id }, data: { status: 'unfulfilled', fulfilledAt: null, trackingNumber: '' } });
      await say('courier', `${label} booking cancelled before pickup · the order is back in Unfulfilled`);
    }
  });
  if (restocked) revalidateTag(CATALOG_TAG, 'max');
  if (via === 'webhook') console.info('[courier] webhook', shipment.courier, shipment.consignmentId, raw, '→', next);
  return applied;
}

export type SyncResult = { checked: number; changed: number; errors: string[] };

/** Asks each courier for the latest status of open bookings, oldest news first. */
export async function syncShipments({ orderId, limit = 60 }: { orderId?: string; limit?: number } = {}): Promise<SyncResult> {
  const open = await db.shipment.findMany({
    where: { active: true, status: { notIn: FINAL_SHIPMENT }, NOT: { consignmentId: '' }, ...(orderId ? { orderId } : {}) },
    orderBy: [{ syncedAt: { sort: 'asc', nulls: 'first' } }],
    take: limit,
  });
  const out: SyncResult = { checked: 0, changed: 0, errors: [] };
  const byCourier = new Map<Courier, Shipment[]>();
  for (const s of open) if (isCourier(s.courier)) byCourier.set(s.courier, [...(byCourier.get(s.courier) ?? []), s]);
  await Promise.all(
    [...byCourier].map(async ([courier, list]) => {
      try {
        await withAccount(courier, async (ctx) => {
          for (const s of list) {
            try {
              const st = await CLIENTS[courier].status(ctx, s);
              out.checked++;
              if (await applyStatus(s, st.raw, st)) out.changed++;
            } catch (e) {
              if (e instanceof CourierError && (e.kind === 'auth' || e.kind === 'setup' || e.kind === 'network')) throw e;
              out.errors.push(`${s.invoice || s.consignmentId}: ${e instanceof Error ? e.message : 'failed'}`);
              await db.shipment.update({ where: { id: s.id }, data: { syncedAt: new Date() } });
            }
          }
        });
      } catch (e) {
        out.errors.push(e instanceof Error ? e.message : `${COURIER_LABELS[courier]} failed`);
      }
    }),
  );
  return out;
}

/** At most every 15 minutes, whoever asks first: keeps statuses fresh even without webhooks. */
export async function syncIfDue() {
  try {
    await getCourierConfig();
    const cutoff = new Date(Date.now() - 15 * 60_000);
    const claimed = await db.courierConfig.updateMany({ where: { id: 1, OR: [{ syncedAt: null }, { syncedAt: { lt: cutoff } }] }, data: { syncedAt: new Date() } });
    if (!claimed.count) return;
    const open = await db.shipment.count({ where: { active: true, status: { notIn: FINAL_SHIPMENT } } });
    if (open) await syncShipments({ limit: 60 });
  } catch (e) {
    console.error('[courier] background sync failed', e);
  }
}

/** Cancels the order's booking before pickup and puts the order back in Unfulfilled. */
export async function cancelBooking(orderId: string, author: string): Promise<{ ok: boolean; message: string }> {
  const s = await db.shipment.findFirst({ where: { orderId, active: true }, orderBy: { createdAt: 'desc' } });
  if (!s || !isCourier(s.courier)) return { ok: false, message: 'This order has no courier booking.' };
  const label = COURIER_LABELS[s.courier];
  if (s.status !== 'booked') return { ok: false, message: `${label} has already picked this parcel up, so the booking can’t be cancelled here.` };
  if (!CAN_CANCEL[s.courier]) {
    return { ok: false, message: `${label}’s API can’t cancel bookings. Cancel it in the ${label} panel; this order updates when ${label} reports it.` };
  }
  try {
    await withAccount(s.courier, (ctx) => CLIENTS[s.courier as Courier].cancel!(ctx, s, `Cancelled by ${author}`));
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : `${label} couldn’t cancel the booking.` };
  }
  await db.$transaction(async (tx) => {
    await tx.shipment.update({ where: { id: s.id }, data: { status: 'cancelled', active: false, syncedAt: new Date() } });
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (o?.status === 'fulfilled') await tx.order.update({ where: { id: orderId }, data: { status: 'unfulfilled', fulfilledAt: null, trackingNumber: '' } });
    await tx.orderEvent.create({ data: { orderId, kind: 'courier', author, message: `${label} booking cancelled · the order is back in Unfulfilled` } });
  });
  return { ok: true, message: `${label} booking cancelled.` };
}
