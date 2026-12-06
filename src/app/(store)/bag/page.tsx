import type { Metadata } from 'next';
import Link from 'next/link';
import { LineControls, PromoForm, StickyCheckout } from '@/components/store/BagControls';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductImage } from '@/components/ui';
import { loadBag, type BagLine } from '@/lib/cart';
import { getCatalog } from '@/lib/catalog';
import { formatMoney } from '@/lib/money';
import { readOwnerKey } from '@/lib/owner';
import { getSettings } from '@/lib/settings';
import { LOW_STOCK } from '@/lib/taxonomy';
import { plural } from '@/lib/utils';

export const metadata: Metadata = { title: 'Bag', robots: { index: false, follow: false } };

export default async function BagPage() {
  const ownerKey = await readOwnerKey();
  const [bag, settings, catalog] = await Promise.all([loadBag(ownerKey), getSettings(), getCatalog()]);
  const { totals } = bag;
  const inBag = new Set([...bag.lines, ...bag.saved].map((l) => l.productId));
  const suggestions = catalog.filter((p) => !inBag.has(p.id) && !p.soldOut).sort((a, b) => b.sales - a.sales).slice(0, 4);
  const blocked = bag.lines.some((l) => !l.available || l.stock <= 0);
  const merchandise = totals.subtotal - totals.discount;
  const freeDelivery = totals.freeShippingRemaining === 0 || (bag.discount?.type === 'shipping' && totals.discountApplied);
  const progress = settings.freeShippingThreshold > 0 ? Math.min(1, (totals.subtotal - totals.discount) / settings.freeShippingThreshold) : 1;

  return (
    <>
      <div className="px-gutter pt-6 pb-16 md:pt-14 md:pb-[clamp(64px,6.7vw,96px)]">
        <div className="mb-5 flex items-baseline gap-3.5 md:mb-10">
          <h1 className="text-[clamp(32px,2.8vw,40px)] leading-none tracking-[-0.03em]">Bag</h1>
          <span className="text-[14px] text-graphite">{bag.count ? plural(bag.count, 'item') : ''}</span>
        </div>

        <div className="flex flex-wrap items-start gap-x-20 gap-y-8 md:gap-y-12">
          <section aria-label="Items in your bag" className="min-w-0 flex-[2_1_560px] border-t border-hairline">
            {bag.lines.length === 0 ? (
              <div className="flex flex-col items-start gap-5 py-10 md:py-14">
                <p className="text-[20px] font-medium tracking-[-0.015em]">Your bag is empty.</p>
                <p className="text-[14px] text-graphite">Pieces you add will be kept here for 30 days.</p>
                <Link href="/shop/new" className="btn btn-primary h-12 px-7">
                  Continue shopping
                </Link>
              </div>
            ) : (
              bag.lines.map((l) => <Line key={l.id} line={l} />)
            )}

            {bag.saved.length ? (
              <div className="mt-10 md:mt-14">
                <h2 className="mb-2 text-[17px] tracking-[-0.015em] md:text-[18px]">Saved for later ({bag.saved.length})</h2>
                <div className="border-t border-hairline">
                  {bag.saved.map((l) => (
                    <Line key={l.id} line={l} />
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {bag.lines.length ? (
            <aside
              aria-labelledby="summary-title"
              className="flex max-w-[440px] flex-[1_1_340px] flex-col gap-5 rounded-card bg-bone p-5 md:sticky md:top-[calc(var(--header-h,64px)+24px)] md:p-8"
            >
              <h2 id="summary-title" className="text-[15px] tracking-normal">
                Order summary
              </h2>

              {totals.freeShippingRemaining > 0 ? (
                <div className="flex flex-col gap-2 text-[12px]">
                  <span>
                    Spend <span className="tabular font-medium">{formatMoney(totals.freeShippingRemaining)}</span> more for free delivery.
                  </span>
                  <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-line">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${progress * 100}%` }} />
                  </span>
                </div>
              ) : (
                <p className="text-[12px] font-medium">Your order qualifies for free delivery.</p>
              )}

              <dl className="flex flex-col gap-3 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-body">Subtotal</dt>
                  <dd className="tabular">{formatMoney(totals.subtotal)}</dd>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-body">Promo {bag.discount?.code}</dt>
                    <dd className="tabular">−{formatMoney(totals.discount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4">
                  <dt className="text-body">Delivery</dt>
                  <dd className="tabular text-right">
                    {freeDelivery ? 'Free' : `${formatMoney(settings.dhakaRate)} Dhaka · ${formatMoney(settings.outsideDhakaRate)} elsewhere`}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-col gap-1 border-t border-line pt-[18px]">
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] font-medium">{freeDelivery ? 'Total' : 'Total before delivery'}</span>
                  <span className="tabular text-[22px] font-medium tracking-[-0.02em]">{formatMoney(merchandise)}</span>
                </div>
                <p className="text-[12px] text-graphite">Includes {formatMoney(totals.vat)} VAT</p>
              </div>

              <PromoForm applied={bag.discount ? { ...bag.discount, error: bag.discountError } : null} />

              {blocked ? (
                <p role="alert" className="notice notice-attention">
                  Some pieces in your bag are no longer available. Remove them to continue.
                </p>
              ) : null}
              {blocked ? (
                <span className="btn btn-primary btn-lg" aria-disabled="true">
                  Continue to checkout
                </span>
              ) : (
                <Link id="bag-checkout" href="/checkout" className="btn btn-primary btn-lg tracking-[0.01em]">
                  Continue to checkout
                </Link>
              )}
              <ul className="flex flex-col gap-2.5 text-[12px] text-body">
                {[
                  `Free delivery over ${formatMoney(settings.freeShippingThreshold)}, anywhere in Bangladesh`,
                  `Exchanges within ${settings.returnWindowDays} days`,
                  'Cash on delivery, bKash, Nagad and cards',
                ].map((t) => (
                  <li key={t} className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-ink" />
                    {t}
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </div>
      </div>

      {bag.lines.length && !blocked ? (
        <StickyCheckout target="bag-checkout" label={freeDelivery ? 'Total' : 'Total before delivery'} total={formatMoney(merchandise)} />
      ) : null}

      {suggestions.length ? (
        <section aria-labelledby="also-like" className="px-gutter pb-16 md:pb-[clamp(80px,8.9vw,128px)]">
          <div className="mb-5 border-t border-hairline pt-12 md:mb-10 md:pt-[clamp(64px,6.7vw,96px)]">
            <h2 id="also-like" className="text-[22px] leading-[1.1] tracking-[-0.02em] md:text-[28px]">
              You may also like
            </h2>
          </div>
          <ul className="rail md:grid md:grid-cols-2 md:gap-x-4 md:gap-y-12 lg:grid-cols-4">
            {suggestions.map((p) => (
              <li key={p.id} className="w-[42vw] md:w-auto">
                <ProductCard product={p} sizes="(max-width: 1024px) 50vw, 25vw" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Line({ line }: { line: BagLine }) {
  const unavailable = !line.available || line.stock <= 0;
  const qty = Math.min(line.quantity, Math.max(line.stock, 0)) || line.quantity;
  return (
    <article className="flex gap-[clamp(16px,2vw,28px)] border-b border-hairline py-5 md:py-7">
      <Link href={`/products/${line.slug}`} aria-label={line.name} className="block w-[clamp(92px,9vw,128px)] shrink-0">
        <ProductImage src={line.image} alt={line.imageAlt} tone={line.colourHex} sizes="128px" className="aspect-[3/4]" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 md:gap-4">
        <div className="flex justify-between gap-3 md:gap-6">
          <div className="flex flex-col gap-1.5 text-[13px]">
            <Link href={`/products/${line.slug}`} className="link-u text-[14px] font-medium md:text-[15px]">
              {line.name}
            </Link>
            <span className="text-graphite">
              {line.colour} · {line.size === 'One size' ? 'One size' : `Size ${line.size}`}
            </span>
            <span className="tabular text-graphite">{formatMoney(line.price)} each</span>
            {unavailable ? (
              <span className="mt-1 chip chip-critical self-start">{line.available ? 'Sold out' : 'No longer available'}</span>
            ) : line.stock <= LOW_STOCK ? (
              <span className="mt-1 inline-flex items-center gap-2 text-[12px]">
                <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-ink" />
                Only {line.stock} left in this size
              </span>
            ) : null}
            {!line.saved && !unavailable && line.quantity > line.stock ? (
              <span className="text-[12px] text-attention">Quantity reduced to {line.stock}: that’s all we have.</span>
            ) : null}
          </div>
          {!line.saved ? <span className="tabular shrink-0 text-[14px] md:text-[15px]">{formatMoney(line.price * qty)}</span> : null}
        </div>
        <LineControls id={line.id} name={line.name} quantity={qty} max={Math.min(10, Math.max(1, line.stock))} saved={line.saved} />
      </div>
    </article>
  );
}
