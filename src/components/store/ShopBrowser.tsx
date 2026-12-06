'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, CloseIcon } from '@/components/icons';
import { Swatch } from '@/components/ui';
import { PRICE_BANDS, SORTS, filterCatalog, type CatalogEntry } from '@/lib/catalog-filter';
import { cn, plural } from '@/lib/utils';
import { ProductCard } from './ProductCard';

const PAGE = 24;

type Editorial = { href: string; eyebrow: string; title: string; cta: string; image?: string } | null;

function readQuery(sp: URLSearchParams) {
  const list = (k: string) => (sp.get(k) ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const sort = sp.get('sort') ?? 'featured';
  const price = sp.get('price') ?? '';
  return {
    colours: list('colour'),
    sizes: list('size'),
    inStock: sp.get('stock') === '1',
    price: PRICE_BANDS.some((b) => b.id === price) ? price : '',
    sort: SORTS.some((s) => s.id === sort) ? sort : 'featured',
  };
}

export function ShopBrowser({ items, editorial }: { items: CatalogEntry[]; editorial: Editorial }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const query = readQuery(new URLSearchParams(sp.toString()));
  const [limit, setLimit] = useState(PAGE);
  const [cols, setCols] = useState<2 | 4>(4);
  const [drawer, setDrawer] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('el_cols');
    if (saved === '2') setCols(2);
  }, []);
  useEffect(() => setLimit(PAGE), [sp]);
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (drawer && !d.open) d.showModal();
    if (!drawer && d.open) d.close();
  }, [drawer]);

  const result = useMemo(() => filterCatalog(items, { ...query }), [items, sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const facets = useMemo(() => filterCatalog(items, {}).facets, [items]);
  const shown = result.items.slice(0, limit);

  function update(patch: Partial<ReturnType<typeof readQuery>>) {
    const next = { ...query, ...patch };
    const p = new URLSearchParams();
    if (next.colours.length) p.set('colour', next.colours.join(','));
    if (next.sizes.length) p.set('size', next.sizes.join(','));
    if (next.price) p.set('price', next.price);
    if (next.inStock) p.set('stock', '1');
    if (next.sort !== 'featured') p.set('sort', next.sort);
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const clearAll = () => update({ colours: [], sizes: [], price: '', inStock: false });

  const chips = [
    ...query.colours.map((c) => ({ label: c, remove: () => update({ colours: query.colours.filter((x) => x !== c) }) })),
    ...query.sizes.map((s) => ({ label: `Size ${s}`, remove: () => update({ sizes: query.sizes.filter((x) => x !== s) }) })),
    ...(query.price ? [{ label: PRICE_BANDS.find((b) => b.id === query.price)!.label, remove: () => update({ price: '' }) }] : []),
    ...(query.inStock ? [{ label: 'In stock', remove: () => update({ inStock: false }) }] : []),
  ];

  const gridCols = cols === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3 xl:grid-cols-4';
  const showEditorial = editorial && chips.length === 0 && shown.length >= 4;

  return (
    <>
      {/* Sticky toolbar */}
      {/* Phones: two pills, Filter and Sort, side by side under the header, within thumb reach. */}
      <div className="px-gutter sticky top-[var(--header-h,64px)] z-30 mt-3 flex min-h-[57px] flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-hairline bg-paper py-1.5 text-[13px] font-medium max-md:mt-1 max-md:min-h-0 max-md:flex-nowrap max-md:gap-2 max-md:border-b-0 max-md:py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-md:flex-1">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            className="inline-flex h-11 items-center gap-2.5 max-md:h-10 max-md:w-full max-md:justify-center max-md:rounded-full max-md:bg-bone"
            aria-haspopup="dialog"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
              <path d="M1 4.5h8M13 4.5h2M1 11.5h2M7 11.5h8" />
              <rect x="9" y="2.5" width="4" height="4" />
              <rect x="3" y="9.5" width="4" height="4" />
            </svg>
            <span>
              <span className="md:hidden">Filter</span>
              <span className="max-md:hidden">Filter &amp; sort</span>
              {chips.length ? ` (${chips.length})` : ''}
            </span>
          </button>
          {chips.length ? (
            <>
              <span aria-hidden="true" className="hidden h-[18px] w-px bg-hairline md:block" />
              {chips.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={c.remove}
                  aria-label={`Remove filter: ${c.label}`}
                  className="hidden h-8 items-center gap-2 rounded-full border border-line bg-paper px-3 text-[12px] hover:border-ink md:inline-flex"
                >
                  {c.label}
                  <CloseIcon size={10} />
                </button>
              ))}
              <button type="button" onClick={clearAll} className="h-11 text-[12px] text-graphite underline underline-offset-4 max-md:hidden">
                Clear all
              </button>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-4 max-md:flex-1">
          {/* Phones: the pill shows the choice in the toolbar's own size, and the real select lies
              invisibly over the whole pill (its text at 16px, so the phone doesn't zoom in on it). */}
          <label className="relative inline-flex h-11 items-center gap-2 max-md:h-10 max-md:w-full max-md:justify-center max-md:rounded-full max-md:bg-bone max-md:px-4 max-md:has-[select:focus-visible]:outline-2 max-md:has-[select:focus-visible]:outline-offset-2 max-md:has-[select:focus-visible]:outline-ink">
            <span className="max-md:sr-only">Sort:</span>
            <span aria-hidden="true" className="truncate font-medium md:hidden">
              {SORTS.find((s) => s.id === query.sort)?.label}
            </span>
            <select
              value={query.sort}
              onChange={(e) => update({ sort: e.target.value })}
              className="h-11 cursor-pointer appearance-none bg-transparent pr-5 font-medium outline-offset-2 max-md:absolute max-md:inset-0 max-md:h-full max-md:w-full max-md:opacity-0"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0 max-md:static max-md:shrink-0" />
          </label>
          <div className="hidden gap-0.5 md:flex">
            {([2, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Show ${n === 2 ? 'two' : 'four'} columns`}
                aria-pressed={cols === n}
                onClick={() => {
                  setCols(n);
                  localStorage.setItem('el_cols', String(n));
                }}
                className={cn('icon-btn', cols === n ? 'text-ink' : 'text-[#B5B2AC]')}
              >
                {n === 2 ? (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="1" y="2" width="6" height="12" />
                    <rect x="9" y="2" width="6" height="12" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="1" y="2" width="2.5" height="12" />
                    <rect x="4.83" y="2" width="2.5" height="12" />
                    <rect x="8.67" y="2" width="2.5" height="12" />
                    <rect x="12.5" y="2" width="2.5" height="12" />
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid */}
      <section aria-label="Products" className="px-gutter pt-4 md:pt-8">
        <p className="sr-only" aria-live="polite">
          {plural(result.total, 'piece')} shown
        </p>
        {result.total === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-card bg-bone px-6 py-20 text-center">
            <h2 className="text-[22px] tracking-[-0.02em]">Nothing matches those filters</h2>
            <p className="max-w-[44ch] text-[14px] text-graphite">Try removing a filter, or browse the whole collection.</p>
            <button type="button" onClick={clearAll} className="btn btn-secondary mt-2">
              Clear filters
            </button>
          </div>
        ) : (
          <ul className={cn('grid grid-cols-2 gap-x-3 gap-y-9 md:gap-x-4 md:gap-y-14', gridCols)}>
            {shown.map((p, i) => (
              <ShopItem key={p.id} index={i} product={p} cols={cols} editorial={showEditorial && i === 3 ? editorial : null} />
            ))}
          </ul>
        )}
      </section>

      {result.total > 0 ? (
        <div className="px-gutter flex flex-col items-center gap-4 pt-12 pb-20 md:pt-20 md:pb-32">
          <span className="tabular text-[12px] text-graphite">
            Showing {shown.length} of {result.total}
          </span>
          <div aria-hidden="true" className="h-px w-[200px] bg-line">
            <div className="h-px bg-ink" style={{ width: `${(shown.length / result.total) * 100}%` }} />
          </div>
          {shown.length < result.total ? (
            <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="btn btn-secondary mt-2 h-12 px-10">
              Load more
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Filter drawer */}
      <dialog ref={dialogRef} className="drawer sheet" aria-labelledby="filter-title" onClose={() => setDrawer(false)} onClick={(e) => e.target === dialogRef.current && setDrawer(false)}>
        <div className="flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6 max-md:h-14 max-md:px-5">
            <h2 id="filter-title" className="text-[15px]">
              Filter &amp; sort
            </h2>
            <button type="button" onClick={() => setDrawer(false)} className="icon-btn -mr-3" aria-label="Close filters">
              <CloseIcon />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 max-md:px-5">
            <fieldset className="border-b border-hairline py-6">
              <legend className="float-left mb-4 w-full text-[13px] font-medium">Sort by</legend>
              <div className="clear-both flex flex-col">
                {SORTS.map((s) => (
                  <label key={s.id} className="check pt-2.5">
                    <input type="radio" name="sort" checked={query.sort === s.id} onChange={() => update({ sort: s.id })} />
                    {s.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {facets.colours.length ? (
              <fieldset className="border-b border-hairline py-6">
                <legend className="float-left mb-4 w-full text-[13px] font-medium">Colour</legend>
                <div className="clear-both grid grid-cols-2 gap-x-4">
                  {facets.colours.map((c) => (
                    <label key={c.name} className="check items-center pt-2">
                      <input type="checkbox" checked={query.colours.includes(c.name)} onChange={() => update({ colours: toggle(query.colours, c.name) })} />
                      <Swatch hex={c.hex} size={12} />
                      <span>{c.name}</span>
                      <span className="tabular ml-auto text-[12px] text-graphite">{c.count}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            {facets.sizes.length ? (
              <fieldset className="border-b border-hairline py-6">
                <legend className="float-left mb-4 w-full text-[13px] font-medium">Size</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {facets.sizes.map((s) => (
                    <button key={s} type="button" className="opt" aria-pressed={query.sizes.includes(s)} onClick={() => update({ sizes: toggle(query.sizes, s) })}>
                      {s}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <fieldset className="border-b border-hairline py-6">
              <legend className="float-left mb-4 w-full text-[13px] font-medium">Price</legend>
              <div className="clear-both flex flex-col">
                {PRICE_BANDS.map((b) => (
                  <label key={b.id} className="check pt-2.5">
                    <input type="checkbox" checked={query.price === b.id} onChange={() => update({ price: query.price === b.id ? '' : b.id })} />
                    {b.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="py-6">
              <label className="check pt-0">
                <input type="checkbox" checked={query.inStock} onChange={() => update({ inStock: !query.inStock })} />
                <span>
                  In stock only
                  <span className="block text-[12px] text-graphite">Hide pieces sold out in your chosen colour and size</span>
                </span>
              </label>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-hairline p-6 max-md:p-4">
            <button type="button" onClick={clearAll} className="btn btn-quiet" disabled={!chips.length}>
              Clear all
            </button>
            <button type="button" onClick={() => setDrawer(false)} className="btn btn-primary">
              Show {plural(result.total, 'piece')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function ShopItem({ product, index, cols, editorial }: { product: CatalogEntry; index: number; cols: 2 | 4; editorial: Editorial }) {
  const sizes = cols === 2 ? '(max-width: 760px) 50vw, 50vw' : '(max-width: 760px) 50vw, (max-width: 1280px) 33vw, 25vw';
  return (
    <>
      <li>
        <ProductCard product={product} priority={index < 4} sizes={sizes} />
      </li>
      {editorial ? (
        <li className="col-span-2">
          <Link
            href={editorial.href}
            className="dark group relative flex h-full min-h-[360px] items-end overflow-hidden p-6 text-paper md:min-h-[440px] md:p-7"
            style={{ background: 'radial-gradient(120% 100% at 65% 30%, #3B3937 0%, #181818 100%)' }}
          >
            {editorial.image ? (
              <>
                <Image src={editorial.image} alt="" fill sizes="(max-width: 760px) 100vw, 50vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
                <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(17,17,17,0.78)_0%,rgba(17,17,17,0.2)_55%,rgba(17,17,17,0)_80%)]" />
              </>
            ) : null}
            <div className="relative flex flex-col items-start gap-3.5">
              <span className="text-[12px] text-ash">{editorial.eyebrow}</span>
              <span className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em]">{editorial.title}</span>
              <span className="arrow-link">
                {editorial.cta}
                <ArrowRight />
              </span>
            </div>
          </Link>
        </li>
      ) : null}
    </>
  );
}

/** Server-rendered fallback (also what crawlers and no-JS visitors see). */
export function StaticGrid({ items }: { items: CatalogEntry[] }) {
  return (
    <section aria-label="Products" className="px-gutter pt-8 pb-32">
      <div className="mb-8 min-h-[57px] border-b border-hairline" />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-14 md:grid-cols-3 xl:grid-cols-4">
        {items.slice(0, PAGE).map((p, i) => (
          <li key={p.id}>
            <ProductCard product={p} priority={i < 4} />
          </li>
        ))}
      </ul>
    </section>
  );
}
