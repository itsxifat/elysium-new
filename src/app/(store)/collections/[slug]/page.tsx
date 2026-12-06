import type { Metadata } from 'next';
import Image, { getImageProps } from 'next/image';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ShopBrowser, StaticGrid } from '@/components/store/ShopBrowser';
import { Breadcrumbs } from '@/components/ui';
import { filterCatalog, getCatalog, getCollections } from '@/lib/catalog';
import { absoluteUrl } from '@/lib/site';
import { isDark, placeholderStyle } from '@/lib/tones';
import { jsonLd, plural } from '@/lib/utils';

export const revalidate = 600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const collection = (await getCollections()).find((c) => c.slug === slug);
  return collection ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await load((await params).slug);
  if (!c) return { title: 'Not found', robots: { index: false } };
  return {
    title: c.name,
    description: c.description || `Shop ${c.name} at Elysium.`,
    alternates: { canonical: `/collections/${c.slug}` },
    openGraph: { title: `${c.name} | Elysium`, description: c.description, url: `/collections/${c.slug}` },
  };
}

export default async function CollectionPage({ params }: Props) {
  const c = await load((await params).slug);
  if (!c) notFound();
  const { items } = filterCatalog(await getCatalog(), { collection: c.slug });
  const banner = c.banner || c.image;
  const dark = banner ? true : isDark(c.tone);
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: c.name,
    description: c.description,
    url: absoluteUrl(`/collections/${c.slug}`),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.slice(0, 24).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absoluteUrl(`/products/${p.slug}`), name: p.name })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      <section
        className={`px-gutter relative flex min-h-[clamp(360px,36vw,520px)] items-end overflow-hidden pt-10 pb-[clamp(24px,2.8vw,40px)] max-md:min-h-[min(68svh,540px)] max-md:pb-8 ${dark ? 'dark text-paper' : ''}`}
        style={banner ? { background: '#161616' } : placeholderStyle(c.tone)}
      >
        {banner ? (
          <>
            {c.banner && c.image && c.banner !== c.image ? <CoverPicture wide={c.banner} tall={c.image} /> : <Image src={banner} alt="" fill preload sizes="100vw" className="object-cover" />}
            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(17,17,17,0.8)_0%,rgba(17,17,17,0.3)_50%,rgba(17,17,17,0.45)_100%)]" />
          </>
        ) : null}
        <div className="absolute top-6 left-[clamp(20px,2.8vw,40px)] z-[1]">
          <Breadcrumbs dark={dark} items={[{ label: 'Home', href: '/' }, { label: 'Collections', href: '/collections' }, { label: c.name }]} />
        </div>
        <div className="relative flex max-w-[640px] flex-col gap-3 md:gap-4">
          <span className={`text-[12px] ${dark ? 'text-ash' : 'text-graphite'}`}>Collection · {plural(items.length, 'piece')}</span>
          <h1 className="text-[clamp(36px,4.4vw,64px)] leading-[0.98] tracking-[-0.035em]">{c.name}</h1>
          {c.description ? <p className={`max-w-[48ch] text-[15px] leading-relaxed max-md:line-clamp-3 max-md:text-[14px] ${dark ? 'text-ash' : 'text-body'}`}>{c.description}</p> : null}
        </div>
      </section>
      <Suspense fallback={<StaticGrid items={items} />}>
        <ShopBrowser items={items} editorial={null} />
      </Suspense>
    </>
  );
}

/**
 * The cover with art direction: the wide banner on wider screens, the collection's own portrait
 * photo on phones, where a wide banner cropped to a tall frame would cut the people out.
 * Each is resized by Next, and a phone downloads only the portrait one.
 */
function CoverPicture({ wide, tall }: { wide: string; tall: string }) {
  const common = { alt: '', sizes: '100vw', quality: 75, loading: 'eager', fetchPriority: 'high' } as const;
  const big = getImageProps({ ...common, src: wide, width: 1536, height: 864 }).props;
  const { srcSet: phone, ...img } = getImageProps({ ...common, src: tall, width: 1024, height: 1280 }).props;
  return (
    <picture>
      <source media="(min-width: 761px)" srcSet={big.srcSet} sizes="100vw" />
      <source media="(max-width: 760px)" srcSet={phone} sizes="100vw" />
      {/* eslint-disable-next-line @next/next/no-img-element -- the img of a Next-optimised <picture> */}
      <img {...img} alt="" className="absolute inset-0 h-full w-full object-cover" />
    </picture>
  );
}
