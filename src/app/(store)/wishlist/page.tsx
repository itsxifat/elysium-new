import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductGrid } from '@/components/store/ProductCard';
import { getCatalog } from '@/lib/catalog';
import { db } from '@/lib/db';
import { readOwnerKey } from '@/lib/owner';
import { getCurrentUser } from '@/lib/auth';
import { plural } from '@/lib/utils';

export const metadata: Metadata = { title: 'Saved pieces', robots: { index: false, follow: false } };

export default async function WishlistPage() {
  const [ownerKey, user] = await Promise.all([readOwnerKey(), getCurrentUser()]);
  const saved = ownerKey
    ? await db.wishlistItem.findMany({ where: { ownerKey }, orderBy: { createdAt: 'desc' }, select: { productId: true } })
    : [];
  const catalog = await getCatalog();
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const products = saved.map((s) => byId.get(s.productId)).filter((p) => !!p);

  return (
    <div className="px-gutter pt-8 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 md:mb-10">
        <div className="flex items-baseline gap-3.5">
          <h1 className="text-[clamp(32px,2.8vw,40px)] leading-none tracking-[-0.03em]">Saved pieces</h1>
          {products.length ? <span className="text-[14px] text-graphite">{plural(products.length, 'piece')}</span> : null}
        </div>
        {!user && products.length ? (
          <p className="text-[13px] text-graphite">
            <Link href="/account/login?next=/wishlist" className="link">
              Sign in
            </Link>{' '}
            to keep your saved pieces on every device.
          </p>
        ) : null}
      </div>
      {products.length ? (
        <ProductGrid products={products} priorityCount={4} />
      ) : (
        <div className="flex flex-col items-start gap-5 border-t border-hairline py-10 md:py-14">
          <p className="text-[20px] font-medium tracking-[-0.015em]">Nothing saved yet.</p>
          <p className="max-w-[48ch] text-[14px] text-graphite">Tap the heart on any piece to keep it here while you decide.</p>
          <Link href="/shop/new" className="btn btn-primary h-12 px-7">
            Discover new arrivals
          </Link>
        </div>
      )}
    </div>
  );
}
