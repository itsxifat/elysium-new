import Image from 'next/image';
import Link from 'next/link';
import { ProductImage, RatingSquares, Swatch } from '@/components/ui';
import type { CatalogEntry } from '@/lib/catalog-filter';
import { formatMoney } from '@/lib/money';
import { isDark } from '@/lib/tones';
import { WishlistButton } from './WishlistButton';

export type CardProduct = Pick<
  CatalogEntry,
  'id' | 'slug' | 'name' | 'price' | 'compareAt' | 'badge' | 'colours' | 'image' | 'imageAlt' | 'hoverImage' | 'soldOut' | 'rating' | 'reviewCount'
>;

export function ProductCard({ product, priority = false, sizes }: { product: CardProduct; priority?: boolean; sizes?: string }) {
  const tone = product.colours[0]?.hex ?? '#D9D5CE';
  const dark = !product.image && isDark(tone);
  const colourLabel =
    product.colours.length > 2 ? `${product.colours.length} colours` : product.colours.map((c) => c.name).join(', ');
  const badge = product.soldOut ? 'Sold out' : product.badge;
  const imgSizes = sizes ?? '(max-width: 760px) 50vw, (max-width: 1200px) 33vw, 25vw';

  return (
    <article className="relative flex flex-col">
      <Link href={`/products/${product.slug}`} className="group flex flex-col gap-2.5 md:gap-3.5">
        <div className="relative">
          <ProductImage
            src={product.image}
            alt={product.imageAlt}
            tone={tone}
            sizes={imgSizes}
            priority={priority}
            className="aspect-[3/4]"
          />
          {product.hoverImage ? (
            <Image
              src={product.hoverImage}
              alt=""
              fill
              sizes={imgSizes}
              className="object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          ) : null}
          {badge ? (
            <span className={`absolute top-3.5 left-3.5 text-[11px] leading-none font-medium ${dark ? 'text-paper' : 'text-ink'}`}>
              {badge}
            </span>
          ) : null}
        </div>
        {/* Phones stack name, price and swatches in a narrow column; wider cards set price beside
            the name and add the colour names and rating. */}
        <div className="flex flex-col gap-1.5 text-[13px]">
          <div className="flex flex-col gap-0.5 md:flex-row md:items-baseline md:justify-between md:gap-4">
            <h3 className="line-clamp-2 text-[13px] font-medium tracking-normal">{product.name}</h3>
            <span className="tabular shrink-0 max-md:text-body">
              {product.compareAt && product.compareAt > product.price ? (
                <>
                  <span className="sr-only">Sale price </span>
                  {formatMoney(product.price)}{' '}
                  <s className="ml-1 text-graphite">
                    <span className="sr-only">was </span>
                    {formatMoney(product.compareAt)}
                  </s>
                </>
              ) : (
                formatMoney(product.price)
              )}
            </span>
          </div>
          <div className="flex items-center gap-[5px] text-[12px] text-graphite">
            {product.colours.slice(0, 4).map((c) => (
              <Swatch key={c.name} hex={c.hex} />
            ))}
            <span className="ml-[5px] max-md:sr-only">{colourLabel}</span>
            {product.rating && product.reviewCount >= 3 ? (
              <span className="ml-auto flex items-center gap-1.5 max-md:hidden">
                <RatingSquares value={product.rating} size={7} label={false} />
                <span className="sr-only">Rated {product.rating} out of 5 from</span>
                <span className="tabular">({product.reviewCount})</span>
              </span>
            ) : null}
          </div>
        </div>
      </Link>
      <WishlistButton productId={product.id} name={product.name} dark={dark} className="absolute top-0.5 right-0.5" />
    </article>
  );
}

export function ProductGrid({ products, priorityCount = 0 }: { products: CardProduct[]; priorityCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-3 md:gap-x-4 md:gap-y-12 xl:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
