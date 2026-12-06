import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChatIcon, LockIcon, ReturnIcon, TruckIcon } from '@/components/icons';
import { HeroSlider } from '@/components/store/HeroSlider';
import { ProductCard, type CardProduct } from '@/components/store/ProductCard';
import { RecentlyViewed } from '@/components/store/RecentlyViewed';
import { Mark } from '@/components/ui';
import { filterCatalog, getCatalog, getCollections } from '@/lib/catalog';
import { getHeroSlides } from '@/lib/hero';
import { formatMoney } from '@/lib/money';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/site';
import { getSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { placeholderStyle } from '@/lib/tones';

// Statically generated and refreshed in the background every 10 minutes (and instantly when
// an admin edits the catalogue), so the home page costs nothing to serve under heavy traffic.
export const revalidate = 600;

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} — Considered clothing` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
};

/** The services strip names only the payment methods that are switched on. */
function payNote(s: { codEnabled: boolean; bkashEnabled: boolean; nagadEnabled: boolean; cardEnabled: boolean }) {
  const ways = [s.codEnabled && 'Cash on delivery', s.bkashEnabled && 'bKash', s.nagadEnabled && 'Nagad', s.cardEnabled && 'card'].filter((w): w is string => Boolean(w));
  if (ways.length === 1 && s.codEnabled) return { icon: <LockIcon />, title: 'Cash on delivery', body: 'Pay when your order arrives, anywhere in Bangladesh.' };
  const list = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways.at(-1)}` : (ways[0] ?? '');
  return { icon: <LockIcon />, title: 'Pay your way', body: `${list.charAt(0).toUpperCase()}${list.slice(1)}.` };
}

export default async function HomePage() {
  const [catalog, collections, settings, slides] = await Promise.all([getCatalog(), getCollections(), getSettings(), getHeroSlides()]);
  const lead = slides[0]!;
  // Six of each: phones swipe through all six in a rail; wider screens show the first four in a row.
  const newest = filterCatalog(catalog, { sort: 'newest' }).items.filter((p) => !p.soldOut).slice(0, 6);
  const newIds = new Set(newest.slice(0, 4).map((p) => p.id));
  const best = filterCatalog(catalog, { sort: 'featured' }).items.filter((p) => !newIds.has(p.id) && !p.soldOut).slice(0, 6);
  const featuredCollections = collections.filter((c) => c.count > 0).slice(0, 3);

  return (
    <>
      {/* Hero: light campaign images crossfading, with the words set on the photo in ink */}
      <HeroSlider slides={slides} />

      {/* Brand statement */}
      <section className="px-gutter py-section flex flex-col items-center gap-7 text-center max-md:gap-6 max-md:py-16">
        <Mark size={40} />
        <p className="max-w-[24ch] text-[clamp(26px,2.5vw,36px)] leading-tight font-normal tracking-[-0.02em] text-balance">{SITE_TAGLINE}</p>
        <Link href="/collections" className="link">
          Explore the collections
        </Link>
      </section>

      {/* Departments */}
      <section aria-label="Shop by department" className="px-gutter grid grid-cols-2 gap-3 pb-16 md:gap-x-4 md:gap-y-12 md:pb-[clamp(80px,8.9vw,128px)]">
        {[
          { href: '/shop/women', label: 'Women', cta: 'Shop women', dark: false, image: settings.womenImage, alt: 'A woman in an ivory linen kurta and wide trousers' },
          { href: '/shop/men', label: 'Men', cta: 'Shop men', dark: true, image: settings.menImage, alt: 'A man in a charcoal wool blazer over a black panjabi' },
        ].map((d) => (
          <Link key={d.href} href={d.href} className="group flex flex-col gap-3 md:gap-[18px]">
            <div className={`ph aspect-[3/4] overflow-hidden md:aspect-[4/5] ${d.dark ? 'ph-dark' : ''}`}>
              {d.image ? (
                <Image src={d.image} alt={d.alt} fill sizes="50vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-4 md:items-baseline">
              <h2 className="text-[17px] tracking-[-0.02em] md:text-[22px]">{d.label}</h2>
              <span className="link max-md:hidden">{d.cta}</span>
              <ArrowRight aria-hidden="true" className="md:hidden" />
            </div>
          </Link>
        ))}
      </section>

      {/* New arrivals */}
      {newest.length ? <ProductRail id="new-arrivals" title="New arrivals" href="/shop/new" more="View all" products={newest} /> : null}

      {/* Collections */}
      {featuredCollections.length ? (
        <section aria-labelledby="collections" className="px-gutter pb-16 md:pb-[clamp(80px,8.9vw,128px)]">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4 md:mb-10">
            <h2 id="collections" className="text-[22px] leading-tight tracking-[-0.02em] md:text-[28px]">
              The collections
            </h2>
            <Link href="/collections" className="link inline-flex min-h-11 items-center">
              All collections
            </Link>
          </div>
          {/* Phones: a rail of tall cards, the next one peeking; wider screens: three across. */}
          <ul className="rail md:grid md:grid-cols-3 md:gap-x-4 md:gap-y-10">
            {featuredCollections.map((c) => (
              <li key={c.slug} className="w-[74vw] md:w-auto">
                <Link href={`/collections/${c.slug}`} className="group flex flex-col gap-3 md:gap-4">
                  <div className="ph aspect-[4/5] overflow-hidden" style={c.image ? undefined : placeholderStyle(c.tone)}>
                    {c.image ? (
                      <Image src={c.image} alt="" fill sizes="(max-width: 760px) 75vw, 33vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
                    ) : null}
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-[16px] tracking-[-0.015em] md:text-[18px]">{c.name}</h3>
                    <span className="tabular text-[12px] text-graphite">{c.count} pieces</span>
                  </div>
                  {c.description ? <p className="-mt-2 max-w-[44ch] text-[13px] leading-relaxed text-graphite max-md:hidden">{c.description}</p> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Lookbook band */}
      <section
        aria-labelledby="lookbook"
        className="dark relative flex min-h-[clamp(460px,52.8vw,760px)] items-end overflow-hidden p-[clamp(20px,2.8vw,40px)] text-paper"
        style={{ background: 'radial-gradient(120% 100% at 70% 30%, #3B3937 0%, #161616 100%)' }}
      >
        {settings.lookbookImage ? (
          <>
            <Image src={settings.lookbookImage} alt="" fill sizes="100vw" className="object-cover object-[65%_center]" />
            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(17,17,17,0.82)_0%,rgba(17,17,17,0.35)_45%,rgba(17,17,17,0)_75%)]" />
          </>
        ) : null}
        <div className="relative flex max-w-[520px] flex-col items-start gap-5">
          <span className="text-[12px] text-ash">Lookbook — {lead.eyebrow}</span>
          <h2 id="lookbook" className="text-[clamp(36px,3.4vw,48px)] leading-[1.05] tracking-[-0.035em]">
            The season, look by look.
          </h2>
          <Link href={lead.ctaHref} className="arrow-link inv mt-1">
            <span>Shop the looks</span>
            <ArrowRight />
          </Link>
        </div>
      </section>

      {/* Best sellers */}
      {best.length ? <ProductRail id="best-sellers" title="Most wanted" href="/shop/all" more="Shop everything" products={best} spaced /> : null}

      <RecentlyViewed />

      {/* Services */}
      <section aria-label="Our services" className="px-gutter grid grid-cols-2 gap-x-5 gap-y-8 bg-bone py-12 md:gap-8 md:py-[72px] lg:grid-cols-4">
        {[
          { icon: <TruckIcon />, title: 'Free delivery', body: `Across all 64 districts on orders over ${formatMoney(settings.freeShippingThreshold)}.` },
          { icon: <ReturnIcon />, title: `Exchanges within ${settings.returnWindowDays} days`, body: 'Swap a size or return unworn pieces.' },
          { icon: <ChatIcon />, title: 'Client care', body: `${settings.careHours}, by phone, WhatsApp or email.` },
          payNote(settings),
        ].map((s) => (
          <div key={s.title} className="flex flex-col gap-2.5">
            {s.icon}
            <span className="text-[13px] font-medium">{s.title}</span>
            <span className="text-[12.5px] leading-relaxed text-graphite md:text-[13px]">{s.body}</span>
          </div>
        ))}
      </section>
    </>
  );
}

/**
 * A row of products. Phones: a rail that swipes card by card, ending in a tile that leads to the
 * full list. Wider screens: the first four in a grid.
 */
function ProductRail({ id, title, href, more, products, spaced = false }: { id: string; title: string; href: string; more: string; products: CardProduct[]; spaced?: boolean }) {
  return (
    <section aria-labelledby={id} className={spaced ? 'px-gutter py-16 md:py-section' : 'px-gutter pb-16 md:pb-[clamp(80px,8.9vw,128px)]'}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4 md:mb-10">
        <h2 id={id} className="text-[22px] leading-tight tracking-[-0.02em] md:text-[28px]">
          {title}
        </h2>
        <Link href={href} className="link inline-flex min-h-11 items-center">
          {more}
        </Link>
      </div>
      <ul className="rail md:grid md:grid-cols-2 md:gap-x-4 md:gap-y-12 lg:grid-cols-4">
        {products.map((p, i) => (
          <li key={p.id} className={cn('w-[42vw] md:w-auto', i >= 4 && 'md:hidden')}>
            <ProductCard product={p} sizes="(max-width: 760px) 42vw, (max-width: 1024px) 50vw, 25vw" />
          </li>
        ))}
        <li className="w-[42vw] md:hidden">
          <Link href={href} className="flex aspect-[3/4] flex-col justify-end gap-2 rounded-[18px] bg-bone p-4 text-[14px] font-medium">
            {more}
            <ArrowRight aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </section>
  );
}
