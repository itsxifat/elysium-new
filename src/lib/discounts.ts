import 'server-only';
import type { Discount } from '@prisma/client';
import { db } from './db';
import { formatMoney } from './money';
import type { DiscountRule } from './pricing';

export function toRule(d: Discount): DiscountRule {
  return { code: d.code, type: d.type as DiscountRule['type'], value: d.value, minSubtotal: d.minSubtotal };
}

export function describeDiscount(d: Pick<Discount, 'type' | 'value' | 'minSubtotal'>): string {
  const what = d.type === 'percent' ? `${d.value}% off` : d.type === 'fixed' ? `${formatMoney(d.value)} off` : 'Free delivery';
  return d.minSubtotal > 0 ? `${what} on orders over ${formatMoney(d.minSubtotal)}` : what;
}

export type DiscountCheck = { ok: true; discount: Discount } | { ok: false; error: string };

export async function checkDiscount(rawCode: string, subtotal: number): Promise<DiscountCheck> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(code)) return { ok: false, error: 'That code isn’t valid.' };
  const d = await db.discount.findUnique({ where: { code } });
  const now = new Date();
  if (!d || !d.active) return { ok: false, error: 'That code isn’t valid.' };
  if (d.startsAt && d.startsAt > now) return { ok: false, error: 'That code isn’t active yet.' };
  if (d.endsAt && d.endsAt < now) return { ok: false, error: 'That code has expired.' };
  if (d.usageLimit != null && d.usedCount >= d.usageLimit) return { ok: false, error: 'That code has been fully used.' };
  if (subtotal < d.minSubtotal) {
    return { ok: false, error: `This code needs a subtotal of ${formatMoney(d.minSubtotal)} or more.` };
  }
  return { ok: true, discount: d };
}
