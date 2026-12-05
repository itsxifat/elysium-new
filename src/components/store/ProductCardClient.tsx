'use client';

import Link from 'next/link';
import { ProductImage } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { isDark } from '@/lib/tones';
import { WishlistButton } from './WishlistButton';

/** A lighter card for client-rendered lists (recently viewed, wishlist suggestions). */
export function ProductCardClient({
  product,
}: {
  product: { id: string; slug: string; name: string; price: number; image: string | null; tone: string };
}) {
  const dark = !product.image && isDark(product.tone);
  return (
    <article className="relative">
      <Link href={`/products/${product.slug}`} className="group flex flex-col gap-3.5">
        <ProductImage
          src={product.image}
          alt={product.name}
          tone={product.tone}
          sizes="(max-width: 1024px) 50vw, 25vw"
          className="aspect-[3/4]"
        />
        <div className="flex items-baseline justify-between gap-4 text-[13px]">
          <h3 className="text-[13px] font-medium tracking-normal">{product.name}</h3>
          <span className="tabular">{formatMoney(product.price)}</span>
        </div>
      </Link>
      <WishlistButton productId={product.id} name={product.name} dark={dark} className="absolute top-0.5 right-0.5" />
    </article>
  );
}
