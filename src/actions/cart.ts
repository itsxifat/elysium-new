'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { bagCount } from '@/lib/cart';
import { db } from '@/lib/db';
import { checkDiscount } from '@/lib/discounts';
import { ensureOwnerKey, readOwnerKey } from '@/lib/owner';
import { clientIp, memoryRateLimit } from '@/lib/rate-limit';

const MAX_PER_LINE = 10;
const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

export type BagResult = { ok: boolean; message: string; count?: number };

async function throttle(): Promise<boolean> {
  return memoryRateLimit(`bag:${await clientIp()}`, 90, 60).ok;
}

export async function addToBag(variantId: string, quantity = 1): Promise<BagResult> {
  const parsedId = id.safeParse(variantId);
  const qty = Math.max(1, Math.min(MAX_PER_LINE, Math.floor(Number(quantity) || 1)));
  if (!parsedId.success) return { ok: false, message: 'Choose a size first.' };
  if (!(await throttle())) return { ok: false, message: 'Too many requests. Please wait a moment.' };

  const variant = await db.variant.findUnique({
    where: { id: parsedId.data },
    include: { product: { select: { name: true, status: true } } },
  });
  if (!variant || variant.product.status !== 'active') return { ok: false, message: 'This piece is no longer available.' };
  if (variant.stock <= 0) return { ok: false, message: `${variant.colour}, ${variant.size} has just sold out.` };

  const ownerKey = await ensureOwnerKey();
  const cart = await db.cart.upsert({ where: { ownerKey }, create: { ownerKey }, update: {} });
  const existing = await db.cartItem.findUnique({
    where: { cartId_variantId_saved: { cartId: cart.id, variantId: variant.id, saved: false } },
  });
  const limit = Math.min(MAX_PER_LINE, variant.stock);
  const next = Math.min(limit, (existing?.quantity ?? 0) + qty);
  if (existing && existing.quantity >= limit) {
    return { ok: false, message: `You already have the maximum available (${limit}) in your bag.`, count: await bagCount(ownerKey) };
  }
  await db.cartItem.upsert({
    where: { cartId_variantId_saved: { cartId: cart.id, variantId: variant.id, saved: false } },
    create: { cartId: cart.id, variantId: variant.id, quantity: next },
    update: { quantity: next },
  });
  return { ok: true, message: `${variant.product.name} added to your bag.`, count: await bagCount(ownerKey) };
}

/** Finds a cart line only if it belongs to the current visitor. */
async function ownLine(itemId: string) {
  const ownerKey = await readOwnerKey();
  if (!ownerKey || !id.safeParse(itemId).success) return null;
  return db.cartItem.findFirst({
    where: { id: itemId, cart: { ownerKey } },
    include: { variant: true },
  });
}

export async function setLineQuantity(itemId: string, quantity: number) {
  if (!(await throttle())) return;
  const line = await ownLine(itemId);
  if (!line) return;
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty <= 0) {
    await db.cartItem.delete({ where: { id: line.id } });
  } else {
    await db.cartItem.update({
      where: { id: line.id },
      data: { quantity: Math.min(qty, MAX_PER_LINE, Math.max(1, line.variant.stock)) },
    });
  }
  refresh();
}

export async function removeLine(itemId: string) {
  const line = await ownLine(itemId);
  if (line) await db.cartItem.delete({ where: { id: line.id } });
  refresh();
}

/** Moves a line between the bag and "saved for later", merging with any matching line. */
export async function toggleSaved(itemId: string) {
  const line = await ownLine(itemId);
  if (!line) return;
  const saved = !line.saved;
  const twin = await db.cartItem.findUnique({
    where: { cartId_variantId_saved: { cartId: line.cartId, variantId: line.variantId, saved } },
  });
  await db.$transaction(async (tx) => {
    if (twin) {
      await tx.cartItem.update({
        where: { id: twin.id },
        data: { quantity: Math.min(MAX_PER_LINE, twin.quantity + line.quantity) },
      });
      await tx.cartItem.delete({ where: { id: line.id } });
    } else {
      await tx.cartItem.update({ where: { id: line.id }, data: { saved } });
    }
  });
  refresh();
}

export type DiscountState = { ok?: boolean; message?: string };

export async function applyDiscount(_prev: DiscountState, formData: FormData): Promise<DiscountState> {
  const code = String(formData.get('code') ?? '').trim().toUpperCase().slice(0, 32);
  if (!code) return { ok: false, message: 'Enter a code.' };
  if (!memoryRateLimit(`discount:${await clientIp()}`, 12, 300).ok) {
    return { ok: false, message: 'Too many attempts. Try again in a few minutes.' };
  }
  const ownerKey = await readOwnerKey();
  if (!ownerKey) return { ok: false, message: 'Add something to your bag first.' };
  const cart = await db.cart.findUnique({
    where: { ownerKey },
    include: { items: { where: { saved: false }, include: { variant: { include: { product: { select: { price: true } } } } } } },
  });
  if (!cart || cart.items.length === 0) return { ok: false, message: 'Add something to your bag first.' };
  const subtotal = cart.items.reduce((s, i) => s + i.variant.product.price * i.quantity, 0);
  const check = await checkDiscount(code, subtotal);
  if (!check.ok) return { ok: false, message: check.error };
  await db.cart.update({ where: { id: cart.id }, data: { discountCode: check.discount.code } });
  refresh();
  return { ok: true, message: `${check.discount.code} applied.` };
}

export async function removeDiscount() {
  const ownerKey = await readOwnerKey();
  if (ownerKey) await db.cart.updateMany({ where: { ownerKey }, data: { discountCode: null } });
  refresh();
}
