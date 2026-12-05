'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSession, destroyAllSessions, hashPassword, requireUser, verifyPassword } from '@/lib/auth';
import { db } from '@/lib/db';
import { rateLimit, tooManyMessage } from '@/lib/rate-limit';
import { RETURN_REASONS } from '@/lib/order-status';
import { getSettingsFresh } from '@/lib/settings';
import { addressSchema, formValues, passwordSchema, toFieldErrors, type FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

export async function updateDetails(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser('/account/details');
  const name = z.string().trim().min(1, { error: 'Enter your name' }).max(80).safeParse(formData.get('name'));
  if (!name.success) return { errors: { name: name.error.issues[0]!.message } };
  const newsletter = formData.get('newsletter') === 'on';
  await db.user.update({ where: { id: user.id }, data: { name: name.data, newsletter } });
  if (newsletter) {
    await db.subscriber.upsert({ where: { email: user.email }, create: { email: user.email, source: 'account' }, update: {} });
  } else {
    await db.subscriber.deleteMany({ where: { email: user.email } });
  }
  refresh();
  return { ok: true, message: 'Your details are saved.' };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser('/account/details');
  const limit = await rateLimit('password', 6, 15 * 60, user.id);
  if (!limit.ok) return { message: tooManyMessage(limit.retryAfter) };
  const current = String(formData.get('current') ?? '');
  const next = passwordSchema.safeParse(formData.get('password'));
  if (!next.success) return { errors: { password: next.error.issues[0]!.message } };
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    return { errors: { current: 'That isn’t your current password' } };
  }
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next.data) } });
  await destroyAllSessions(user.id); // sign out every other device
  await createSession(user.id);
  return { ok: true, message: 'Password changed. Other devices have been signed out.' };
}

function readAddress(formData: FormData) {
  return addressSchema.safeParse({
    name: formData.get('name'),
    line1: formData.get('line1'),
    line2: formData.get('line2') ?? '',
    city: formData.get('city'),
    region: formData.get('region') ?? '',
    postcode: formData.get('postcode') ?? '',
    phone: formData.get('phone') ?? '',
  });
}

export async function saveAddress(addressId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser('/account/addresses');
  const values = formValues(formData, ['name', 'line1', 'line2', 'city', 'region', 'postcode', 'phone']);
  const parsed = readAddress(formData);
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values };
  const makeDefault = formData.get('isDefault') === 'on';

  if (addressId) {
    const own = await db.address.findFirst({ where: { id: addressId, userId: user.id } });
    if (!own) return { message: 'That address could not be found.' };
    await db.$transaction([
      ...(makeDefault ? [db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } })] : []),
      db.address.update({ where: { id: own.id }, data: { ...parsed.data, ...(makeDefault ? { isDefault: true } : {}) } }),
    ]);
  } else {
    const count = await db.address.count({ where: { userId: user.id } });
    if (count >= 10) return { message: 'You can save up to 10 addresses. Remove one first.' };
    await db.$transaction([
      ...(makeDefault ? [db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } })] : []),
      db.address.create({ data: { ...parsed.data, userId: user.id, isDefault: makeDefault || count === 0 } }),
    ]);
  }
  redirect('/account/addresses');
}

export async function deleteAddress(addressId: string) {
  const user = await requireUser('/account/addresses');
  if (!id.safeParse(addressId).success) return;
  const own = await db.address.findFirst({ where: { id: addressId, userId: user.id } });
  if (!own) return;
  await db.address.delete({ where: { id: own.id } });
  if (own.isDefault) {
    const first = await db.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
    if (first) await db.address.update({ where: { id: first.id }, data: { isDefault: true } });
  }
  refresh();
}

export async function makeDefaultAddress(addressId: string) {
  const user = await requireUser('/account/addresses');
  if (!id.safeParse(addressId).success) return;
  const own = await db.address.findFirst({ where: { id: addressId, userId: user.id } });
  if (!own) return;
  await db.$transaction([
    db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } }),
    db.address.update({ where: { id: own.id }, data: { isDefault: true } }),
  ]);
  refresh();
}

export async function requestReturn(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser('/account/orders');
  if (!id.safeParse(orderId).success) return { message: 'Order not found.' };
  const order = await db.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { items: true, returns: true },
  });
  if (!order) return { message: 'Order not found.' };
  if (order.status !== 'delivered' || !order.deliveredAt) return { message: 'Returns open once your order has been delivered.' };
  const settings = await getSettingsFresh();
  const closes = new Date(order.deliveredAt.getTime() + settings.returnWindowDays * 86_400_000);
  if (closes < new Date()) return { message: `The ${settings.returnWindowDays}-day return window for this order has closed.` };

  const reason = String(formData.get('reason') ?? '');
  if (!(RETURN_REASONS as readonly string[]).includes(reason)) return { errors: { reason: 'Choose a reason' } };
  const note = String(formData.get('note') ?? '').trim().slice(0, 500);

  // Units already in an open or completed return can't be returned twice.
  const pending = new Map<string, number>();
  for (const r of order.returns) {
    if (r.status === 'rejected') continue;
    for (const it of JSON.parse(r.items) as { orderItemId: string; quantity: number }[]) {
      pending.set(it.orderItemId, (pending.get(it.orderItemId) ?? 0) + it.quantity);
    }
  }
  const items: { orderItemId: string; quantity: number }[] = [];
  let refund = 0;
  for (const it of order.items) {
    const want = Math.floor(Number(formData.get(`qty_${it.id}`) ?? 0));
    const available = it.quantity - (pending.get(it.id) ?? 0);
    if (want > 0 && want <= available) {
      items.push({ orderItemId: it.id, quantity: want });
      refund += it.price * want;
    }
  }
  if (!items.length) return { errors: { items: 'Choose at least one piece to return' } };

  await db.$transaction([
    db.returnRequest.create({ data: { orderId: order.id, reason, note, items: JSON.stringify(items), refundAmount: refund } }),
    db.orderEvent.create({
      data: {
        orderId: order.id,
        kind: 'return',
        author: user.name,
        message: `Return requested for ${items.reduce((s, i) => s + i.quantity, 0)} item(s) · ${reason}`,
      },
    }),
  ]);
  refresh();
  return { ok: true, message: 'Return requested. We’ve emailed your prepaid label — drop the parcel at any carrier point.' };
}
