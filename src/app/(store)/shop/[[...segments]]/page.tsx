import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ShopBrowser, StaticGrid } from '@/components/store/ShopBrowser';
import { Breadcrumbs } from '@/components/ui';
import { filterCatalog, getCatalog, getCollections } from '@/lib/catalog';
import { parseShopSegments } from '@/lib/shop-scope';
import { absoluteUrl } from '@/lib/site';
import { cn, jsonLd, plural } from '@/lib/utils';

// Each listing is rendered once, cached, and refreshed in the background (ISR). Filters and
// sorting run in the browser against that cached data, so they never hit the server.
export const revalidate = 600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ segments?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const scope = parseShopSegments((await params).segments);
  if (!scope) return {};
  return {
    title: scope.title,
    description: scope.description,
    alternates: { canonical: scope.path }, // filtered/sorted variants all canonicalise here
    openGraph: { title: `${scope.title} | Elysium`, description: scope.description, url: scope.path },
  };
}

export default async function ShopPage({ params }: Props) {
  const scope = parseShopSegments((await params).segments);
  if (!scope) notFound();

  const [catalog, collections] = await Promise.all([getCatalog(), getCollections()]);
  const { items } = filterCatalog(catalog, {
    gender: scope.gender,
    category: scope.category,
    subcategory: scope.subcategory,
    newOnly: scope.newOnly,
  });
  const feature = collections.find((c) => c.count > 0 && (scope.category !== 'outerwear' || c.slug === 'the-winter-edit')) ?? collections[0];
  const editorial = feature ? { href: `/collections/${feature.slug}`, eyebrow: 'Edit', title: feature.name, cta: 'Shop the edit', image: feature.banner || feature.image } : null;

  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: scope.crumbs.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.label,
          item: absoluteUrl(c.href ?? scope.path),
        })),
      },
      {
        '@type': 'CollectionPage',
        name: scope.title,
        description: scope.description,
        url: absoluteUrl(scope.path),
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: items.length,
          itemListElement: items.slice(0, 24).map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: absoluteUrl(`/products/${p.slug}`),
            name: p.name,
          })),
        },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      <section className="px-gutter pt-6 md:pt-10">
        <Breadcrumbs items={scope.crumbs} />
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 md:mt-6">
          <div className="flex items-baseline gap-3 md:gap-4">
            <h1 className="text-[clamp(34px,3.9vw,56px)] leading-none tracking-[-0.035em]">{scope.title}</h1>
            <span className="tabular text-[13px] text-graphite">{plural(items.length, 'piece')}</span>
          </div>
          <p className="max-w-[40ch] text-[14px] leading-relaxed text-graphite max-md:hidden">{scope.description}</p>
        </div>
        {/* Phones: one row of pills that swipes; wider screens: underlined links that wrap. */}
        <nav aria-label={`${scope.title} categories`} className="rail mt-7 flex flex-wrap gap-x-7 gap-y-1 text-[13px] font-medium max-md:mt-5 max-md:flex-nowrap max-md:gap-2">
          {scope.subnav.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              aria-current={s.current ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center max-md:h-9 max-md:min-h-0 max-md:rounded-full max-md:px-4 max-md:no-underline',
                s.current ? 'underline decoration-1 underline-offset-[6px] max-md:bg-ink max-md:text-paper' : 'link-u text-graphite hover:text-ink max-md:bg-bone max-md:text-ink',
              )}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </section>
      <Suspense fallback={<StaticGrid items={items} />}>
        <ShopBrowser items={items} editorial={editorial} />
      </Suspense>
    </>
  );
}
