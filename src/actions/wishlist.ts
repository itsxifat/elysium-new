'use server';

import { z } from 'zod';
import { db } from '@/lib/db';
import { ensureOwnerKey } from '@/lib/owner';
import { clientIp, memoryRateLimit } from '@/lib/rate-limit';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

/** Toggles a product on the visitor's wishlist and returns the new list of product ids. */
export async function toggleWishlist(productId: string): Promise<{ ok: boolean; saved: boolean; ids: string[] }> {
  const parsed = id.safeParse(productId);
  if (!parsed.success || !memoryRateLimit(`wish:${await clientIp()}`, 60, 60).ok) {
    return { ok: false, saved: false, ids: [] };
  }
  const product = await db.product.findFirst({ where: { id: parsed.data, status: 'active' }, select: { id: true } });
  if (!product) return { ok: false, saved: false, ids: [] };

  const ownerKey = await ensureOwnerKey();
  const existing = await db.wishlistItem.findUnique({ where: { ownerKey_productId: { ownerKey, productId: product.id } } });
  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
  } else {
    const count = await db.wishlistItem.count({ where: { ownerKey } });
    if (count >= 200) return { ok: false, saved: false, ids: [] };
    await db.wishlistItem.create({ data: { ownerKey, productId: product.id } });
  }
  const ids = (await db.wishlistItem.findMany({ where: { ownerKey }, select: { productId: true } })).map((w) => w.productId);
  return { ok: true, saved: !existing, ids };
}
