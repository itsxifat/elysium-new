import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductView } from '@/components/store/ProductView';
import { RecentlyViewed } from '@/components/store/RecentlyViewed';
import { ReviewsSection } from '@/components/store/ReviewsSection';
import { Breadcrumbs } from '@/components/ui';
import { getCatalog, getProduct, getReviews } from '@/lib/catalog';
import { absoluteUrl, SITE_NAME } from '@/lib/site';
import { getSettings } from '@/lib/settings';
import { genderLabel } from '@/lib/taxonomy';
import { jsonLd } from '@/lib/utils';

// Product pages are generated on first visit, cached, and refreshed in the background.
// Admin edits refresh them immediately; live stock is fetched separately by the browser.
export const revalidate = 600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Not found', robots: { index: false } };
  const title = product.seoTitle || `${product.name} — ${product.colours.map((c) => c.name).join(', ')}`;
  const description =
    product.seoDescription || product.description.slice(0, 155) || `${product.name} by ${SITE_NAME}. ${product.categoryLabel}.`;
  const image = product.images[0]?.url;
  return {
    title,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: 'website',
      title: `${product.name} | ${SITE_NAME}`,
      description,
      url: `/products/${product.slug}`,
      images: image ? [{ url: image, alt: product.images[0]!.alt }] : undefined,
    },
    twitter: { card: 'summary_large_image', title: `${product.name} | ${SITE_NAME}`, description },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const [reviews, catalog, settings] = await Promise.all([getReviews(product.id), getCatalog(), getSettings()]);

  // Complete the look: other categories first, preferring the same collection and department.
  const inCollections = new Set(product.collections.map((c) => c.slug));
  const related = catalog
    .filter((p) => p.id !== product.id && !p.soldOut && (p.gender === product.gender || p.gender === 'unisex' || product.gender === 'unisex'))
    .map((p) => ({
      p,
      score: (p.category !== product.category ? 4 : 0) + (p.collections.some((c) => inCollections.has(c)) ? 3 : 0) + Math.min(2, p.sales / 20),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.p);

  const dept = product.gender === 'unisex' ? 'all' : product.gender;
  const crumbs = [
    { label: 'Home', href: '/' },
    { label: product.gender === 'unisex' ? 'All clothing' : genderLabel(product.gender), href: `/shop/${dept}` },
    { label: product.categoryLabel, href: `/shop/${dept}/${product.category}` },
    { label: product.name },
  ];

  const url = absoluteUrl(`/products/${product.slug}`);
  const variants = product.colours.flatMap((c) => c.sizes.map((s) => ({ ...s, colour: c.name })));
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        '@id': `${url}#product`,
        name: product.name,
        description: product.description,
        sku: product.sku,
        url,
        image: product.images.length ? product.images.map((i) => absoluteUrl(i.url)) : [absoluteUrl('/brand/logo-black.png')],
        brand: { '@type': 'Brand', name: SITE_NAME },
        category: product.categoryLabel,
        color: product.colours.map((c) => c.name).join(', '),
        material: product.composition || undefined,
        offers: {
          '@type': 'Offer',
          priceCurrency: 'BDT',
          price: (product.price / 100).toFixed(2),
          itemCondition: 'https://schema.org/NewCondition',
          availability: variants.some((v) => v.stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          url,
          seller: { '@id': absoluteUrl('/#organization') },
          shippingDetails: [
            { zone: 'Dhaka', rate: product.price >= settings.freeShippingThreshold ? 0 : settings.dhakaRate, days: [1, 2] },
            { zone: 'Bangladesh', rate: product.price >= settings.freeShippingThreshold ? 0 : settings.outsideDhakaRate, days: [3, 5] },
          ].map((z) => ({
            '@type': 'OfferShippingDetails',
            shippingLabel: z.zone === 'Dhaka' ? 'Inside Dhaka' : 'Outside Dhaka',
            shippingRate: { '@type': 'MonetaryAmount', value: (z.rate / 100).toFixed(2), currency: 'BDT' },
            shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD', ...(z.zone === 'Dhaka' ? { addressRegion: 'Dhaka' } : {}) },
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
              transitTime: { '@type': 'QuantitativeValue', minValue: z.days[0], maxValue: z.days[1], unitCode: 'DAY' },
            },
          })),
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'BD',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: settings.returnWindowDays,
            returnMethod: 'https://schema.org/ReturnByMail',
            returnFees: 'https://schema.org/FreeReturn',
          },
        },
        ...(reviews.count
          ? {
              aggregateRating: { '@type': 'AggregateRating', ratingValue: reviews.average, reviewCount: reviews.count, bestRating: 5, worstRating: 1 },
              review: reviews.reviews.slice(0, 5).map((r) => ({
                '@type': 'Review',
                name: r.title,
                reviewBody: r.body,
                datePublished: r.createdAt.slice(0, 10),
                author: { '@type': 'Person', name: r.name },
                reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
              })),
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: absoluteUrl(c.href ?? `/products/${product.slug}`) })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      {/* Phones skip the trail: the photos start right under the header. */}
      <div className="px-gutter py-5 max-md:hidden">
        <Breadcrumbs items={crumbs} />
      </div>
      <ProductView
        product={product}
        rating={{ average: reviews.average, count: reviews.count }}
        fitAverage={reviews.fitCount >= 2 ? reviews.fitAverage : null}
        freeShippingThreshold={settings.freeShippingThreshold}
        returnWindowDays={settings.returnWindowDays}
      />
      <ReviewsSection slug={product.slug} summary={reviews} />
      {related.length ? (
        <section aria-labelledby="complete-look" className="px-gutter pb-16 md:pb-[clamp(80px,8.9vw,128px)]">
          <div className="mb-5 border-t border-hairline pt-12 md:mb-10 md:pt-[clamp(64px,6.7vw,96px)]">
            <h2 id="complete-look" className="text-[22px] leading-[1.1] tracking-[-0.02em] md:text-[28px]">
              Complete the look
            </h2>
          </div>
          <ul className="rail md:grid md:grid-cols-2 md:gap-x-4 md:gap-y-12 lg:grid-cols-4">
            {related.map((p) => (
              <li key={p.id} className="w-[42vw] md:w-auto">
                <ProductCard product={p} sizes="(max-width: 1024px) 50vw, 25vw" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <RecentlyViewed excludeId={product.id} />
    </>
  );
}
