import 'server-only';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from './db';
import { getCurrentUser } from './auth';

// Bags and wishlists belong to an "owner": a signed-in user, or an anonymous guest token.
const GUEST_COOKIE = 'el_guest';

function validGuest(token: string | undefined): token is string {
  return !!token && /^[A-Za-z0-9_-]{20,64}$/.test(token);
}

/** Read-only: returns null when the visitor has neither a session nor a guest cookie yet. */
export async function readOwnerKey(): Promise<string | null> {
  const user = await getCurrentUser();
  if (user) return `u:${user.id}`;
  const guest = (await cookies()).get(GUEST_COOKIE)?.value;
  return validGuest(guest) ? `g:${guest}` : null;
}

/** For Server Actions: creates the guest cookie if needed. */
export async function ensureOwnerKey(): Promise<string> {
  const existing = await readOwnerKey();
  if (existing) return existing;
  const token = randomBytes(24).toString('base64url');
  (await cookies()).set(GUEST_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return `g:${token}`;
}

/** After sign-in, move the guest's bag and wishlist onto the account. */
export async function mergeGuestInto(userId: string) {
  const guest = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!validGuest(guest)) return;
  const guestKey = `g:${guest}`;
  const userKey = `u:${userId}`;

  const guestCart = await db.cart.findUnique({ where: { ownerKey: guestKey }, include: { items: true } });
  if (guestCart && guestCart.items.length) {
    const userCart = await db.cart.upsert({
      where: { ownerKey: userKey },
      create: { ownerKey: userKey, discountCode: guestCart.discountCode },
      update: {},
    });
    for (const item of guestCart.items) {
      await db.cartItem.upsert({
        where: { cartId_variantId_saved: { cartId: userCart.id, variantId: item.variantId, saved: item.saved } },
        create: { cartId: userCart.id, variantId: item.variantId, quantity: item.quantity, saved: item.saved },
        update: { quantity: { increment: item.quantity } },
      });
    }
  }
  if (guestCart) await db.cart.delete({ where: { id: guestCart.id } });

  const wish = await db.wishlistItem.findMany({ where: { ownerKey: guestKey } });
  for (const w of wish) {
    await db.wishlistItem.upsert({
      where: { ownerKey_productId: { ownerKey: userKey, productId: w.productId } },
      create: { ownerKey: userKey, productId: w.productId },
      update: {},
    });
  }
  await db.wishlistItem.deleteMany({ where: { ownerKey: guestKey } });
}
