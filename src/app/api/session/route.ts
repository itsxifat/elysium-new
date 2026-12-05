import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { bagCount } from '@/lib/cart';
import { db } from '@/lib/db';
import { readOwnerKey } from '@/lib/owner';
import { NO_STORE } from '@/lib/security';

// Per-visitor header state (signed-in name, bag count, saved pieces). Kept out of the pages
// themselves so those can be cached and served to everyone.
export const dynamic = 'force-dynamic';

export async function GET() {
  const [user, ownerKey] = await Promise.all([getCurrentUser(), readOwnerKey()]);
  const [bag, wishlist] = ownerKey
    ? await Promise.all([
        bagCount(ownerKey),
        db.wishlistItem.findMany({ where: { ownerKey }, select: { productId: true }, take: 200 }),
      ])
    : [0, []];
  return NextResponse.json(
    {
      user: user ? { name: user.name.split(' ')[0], role: user.role } : null,
      bag,
      wishlist: wishlist.map((w) => w.productId),
    },
    { headers: NO_STORE },
  );
}
