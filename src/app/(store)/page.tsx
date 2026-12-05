import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChatIcon, LockIcon, ReturnIcon, TruckIcon } from '@/components/icons';
import { ProductCard } from '@/components/store/ProductCard';
import { RecentlyViewed } from '@/components/store/RecentlyViewed';
import { Mark } from '@/components/ui';
import { filterCatalog, getCatalog, getCollections } from '@/lib/catalog';
import { formatMoney } from '@/lib/money';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/site';
import { getSettings } from '@/lib/settings';
import { placeholderStyle } from '@/lib/tones';

// Statically generated and refreshed in the background every 10 minutes (and instantly when
// an admin edits the catalogue), so the home page costs nothing to serve under heavy traffic.
export const revalidate = 600;

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME} — Considered clothing` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const [catalog, collections, settings] = await Promise.all([getCatalog(), getCollections(), getSettings()]);
  const newest = filterCatalog(catalog, { sort: 'newest' }).items.filter((p) => !p.soldOut).slice(0, 4);
  const newIds = new Set(newest.map((p) => p.id));
  const best = filterCatalog(catalog, { sort: 'featured' }).items.filter((p) => !newIds.has(p.id) && !p.soldOut).slice(0, 4);
  const featuredCollections = collections.filter((c) => c.count > 0).slice(0, 3);

  return (
    <>
      {/* Hero: campaign image full bleed, ink panel bottom-left */}
      <section
        aria-label={`${settings.heroEyebrow} — ${settings.heroTitle}`}
        className="px-gutter relative flex min-h-[clamp(600px,60vw,880px)] items-end overflow-hidden pt-32 pb-[clamp(20px,2.8vw,40px)]"
        style={{ background: 'radial-gradient(120% 90% at 62% 30%, #F0EEEA 0%, #DAD6CF 100%)' }}
      >
        {settings.heroImage ? (
          <Image src={settings.heroImage} alt="" fill priority sizes="100vw" className="object-cover object-[70%_center]" />
        ) : null}
        <div className="dark relative flex aspect-square w-[min(400px,100%)] flex-col justify-between rounded-card bg-ink p-8 text-paper">
          <span className="text-[12px] text-ash">{settings.heroEyebrow}</span>
          <div className="flex flex-col items-start gap-5">
            <h1 className="text-[clamp(36px,3.4vw,48px)] leading-none tracking-[-0.035em]">{settings.heroTitle}</h1>
            <p className="max-w-[30ch] text-[14px] leading-relaxed text-ash">The first collection of the season, now online.</p>
            <Link href={settings.heroCtaHref} className="arrow-link inv mt-2">
              <span>{settings.heroCtaLabel}</span>
              <ArrowRight />
            </Link>
          </div>
        </div>
      </section>

      {/* Brand statement */}
      <section className="px-gutter py-section flex flex-col items-center gap-7 text-center">
        <Mark size={40} />
        <p className="max-w-[24ch] text-[clamp(26px,2.5vw,36px)] leading-tight font-normal tracking-[-0.02em] text-balance">{SITE_TAGLINE}</p>
        <Link href="/collections" className="link">
          Explore the collections
        </Link>
      </section>

      {/* Departments */}
      <section aria-label="Shop by department" className="px-gutter grid grid-cols-1 gap-x-4 gap-y-12 pb-[clamp(80px,8.9vw,128px)] md:grid-cols-2">
        {[
          { href: '/shop/women', label: 'Women', cta: 'Shop women', dark: false, image: settings.womenImage, alt: 'A woman in an ivory linen kurta and wide trousers' },
          { href: '/shop/men', label: 'Men', cta: 'Shop men', dark: true, image: settings.menImage, alt: 'A man in a charcoal wool blazer over a black panjabi' },
        ].map((d) => (
          <Link key={d.href} href={d.href} className="group flex flex-col gap-[18px]">
            <div className={`ph aspect-[4/5] overflow-hidden ${d.dark ? 'ph-dark' : ''}`}>
              {d.image ? (
                <Image src={d.image} alt={d.alt} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
              ) : null}
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-[22px] tracking-[-0.02em]">{d.label}</h2>
              <span className="link">{d.cta}</span>
            </div>
          </Link>
        ))}
      </section>

      {/* New arrivals */}
      {newest.length ? (
        <section aria-labelledby="new-arrivals" className="px-gutter pb-[clamp(80px,8.9vw,128px)]">
          <div className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="new-arrivals" className="text-[28px] leading-tight tracking-[-0.02em]">
              New arrivals
            </h2>
            <Link href="/shop/new" className="link inline-flex min-h-11 items-center">
              View all
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-12 lg:grid-cols-4">
            {newest.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} sizes="(max-width: 1024px) 50vw, 25vw" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Collections */}
      {featuredCollections.length ? (
        <section aria-labelledby="collections" className="px-gutter pb-[clamp(80px,8.9vw,128px)]">
          <div className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="collections" className="text-[28px] leading-tight tracking-[-0.02em]">
              The collections
            </h2>
            <Link href="/collections" className="link inline-flex min-h-11 items-center">
              All collections
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-10 md:grid-cols-3">
            {featuredCollections.map((c) => (
              <li key={c.slug}>
                <Link href={`/collections/${c.slug}`} className="group flex flex-col gap-4">
                  <div className="ph aspect-[4/5] overflow-hidden" style={c.image ? undefined : placeholderStyle(c.tone)}>
                    {c.image ? (
                      <Image src={c.image} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]" />
                    ) : null}
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-[18px] tracking-[-0.015em]">{c.name}</h3>
                    <span className="tabular text-[12px] text-graphite">{c.count} pieces</span>
                  </div>
                  {c.description ? <p className="-mt-2 max-w-[44ch] text-[13px] leading-relaxed text-graphite">{c.description}</p> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Lookbook band */}
      <section
        aria-labelledby="lookbook"
        className="dark relative flex min-h-[clamp(520px,52.8vw,760px)] items-end overflow-hidden p-[clamp(20px,2.8vw,40px)] text-paper"
        style={{ background: 'radial-gradient(120% 100% at 70% 30%, #3B3937 0%, #161616 100%)' }}
      >
        {settings.lookbookImage ? (
          <>
            <Image src={settings.lookbookImage} alt="" fill sizes="100vw" className="object-cover object-[65%_center]" />
            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(17,17,17,0.82)_0%,rgba(17,17,17,0.35)_45%,rgba(17,17,17,0)_75%)]" />
          </>
        ) : null}
        <div className="relative flex max-w-[520px] flex-col items-start gap-5">
          <span className="text-[12px] text-ash">Lookbook — {settings.heroEyebrow}</span>
          <h2 id="lookbook" className="text-[clamp(36px,3.4vw,48px)] leading-[1.05] tracking-[-0.035em]">
            The season, look by look.
          </h2>
          <Link href={settings.heroCtaHref} className="arrow-link inv mt-1">
            <span>Shop the looks</span>
            <ArrowRight />
          </Link>
        </div>
      </section>

      {/* Best sellers */}
      {best.length ? (
        <section aria-labelledby="best-sellers" className="px-gutter py-section">
          <div className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="best-sellers" className="text-[28px] leading-tight tracking-[-0.02em]">
              Most wanted
            </h2>
            <Link href="/shop/all" className="link inline-flex min-h-11 items-center">
              Shop everything
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-12 lg:grid-cols-4">
            {best.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} sizes="(max-width: 1024px) 50vw, 25vw" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <RecentlyViewed />

      {/* Services */}
      <section aria-label="Our services" className="px-gutter grid grid-cols-1 gap-8 bg-bone py-[72px] sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: <TruckIcon />, title: 'Free delivery', body: `Across all 64 districts on orders over ${formatMoney(settings.freeShippingThreshold)}.` },
          { icon: <ReturnIcon />, title: `Exchanges within ${settings.returnWindowDays} days`, body: 'Swap a size or return unworn pieces.' },
          { icon: <ChatIcon />, title: 'Client care', body: `${settings.careHours}, by phone, WhatsApp or email.` },
          { icon: <LockIcon />, title: 'Pay your way', body: 'Cash on delivery, bKash, Nagad or card.' },
        ].map((s) => (
          <div key={s.title} className="flex flex-col gap-2.5">
            {s.icon}
            <span className="text-[13px] font-medium">{s.title}</span>
            <span className="text-[13px] leading-relaxed text-graphite">{s.body}</span>
          </div>
        ))}
      </section>
    </>
  );
}
