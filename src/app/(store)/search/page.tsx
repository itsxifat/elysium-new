import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchIcon } from '@/components/icons';
import { ProductGrid } from '@/components/store/ProductCard';
import { filterCatalog, getCatalog } from '@/lib/catalog';
import { CATEGORIES } from '@/lib/taxonomy';
import { plural } from '@/lib/utils';

// Search results depend on the query, so this page renders per request, but it reads only
// the in-memory catalogue cache: no database work. Result pages are kept out of the index.
export const metadata: Metadata = {
  title: 'Search',
  robots: { index: false, follow: true },
};

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw ?? '').trim().slice(0, 60);
  const { items, total } = q ? filterCatalog(await getCatalog(), { q, sort: 'featured' }) : { items: [], total: 0 };

  return (
    <div className="px-gutter pt-5 pb-[clamp(64px,8.9vw,128px)] md:pt-10">
      {/* Phones: a rounded bone field with a round search button inside it; wider screens: a big underlined line. */}
      <form
        role="search"
        action="/search"
        className="flex max-w-[720px] items-center gap-4 border-b border-ink max-md:gap-2 max-md:rounded-full max-md:border-0 max-md:bg-bone max-md:py-1 max-md:pr-1 max-md:pl-5"
      >
        <label htmlFor="search-q" className="sr-only">
          Search Elysium
        </label>
        <input
          id="search-q"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={60}
          placeholder="Search panjabi, kurta, colours…"
          className="h-16 min-w-0 flex-1 bg-transparent text-[clamp(24px,2.4vw,32px)] tracking-[-0.02em] outline-none max-md:h-11 max-md:text-[17px] max-md:tracking-normal"
        />
        <button type="submit" className="btn btn-primary max-md:w-11 max-md:px-0">
          <SearchIcon className="md:hidden" />
          <span className="max-md:sr-only">Search</span>
        </button>
      </form>
      <h1 className="my-6 text-[15px] font-normal tracking-normal text-graphite md:my-10" aria-live="polite">
        {q ? (
          <>
            {plural(total, 'result')} for <span className="text-ink">“{q}”</span>
          </>
        ) : (
          'What are you looking for?'
        )}
      </h1>
      {items.length ? (
        <ProductGrid products={items} priorityCount={4} />
      ) : (
        <div className="flex flex-col gap-6 rounded-card bg-bone p-6 md:p-10">
          <p className="text-[15px]">{q ? 'Nothing matches that search. Try a garment, fabric or colour — or browse a category:' : 'Browse a category:'}</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Link key={c.id} href={`/shop/all/${c.id}`} className="opt">
                {c.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
