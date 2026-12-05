import 'server-only';
import { unstable_cache } from 'next/cache';
import { db } from './db';
import type { CatalogEntry, ColourOption } from './catalog-filter';
import { categoryByLabel, sortSizes } from './taxonomy';

export { SORTS, filterCatalog, type CatalogEntry, type CatalogQuery, type ColourOption, type SortId } from './catalog-filter';

// Storefront reads go through these cached functions, so a page view costs no database
// work at all once warm. Admin edits invalidate the CATALOG_TAG (and per-product tags).
export const CATALOG_TAG = 'catalog';
export const productTag = (slug: string) => `product:${slug}`;
export const REVIEWS_TAG = 'reviews';

async function loadCatalog(): Promise<CatalogEntry[]> {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const [products, sales, ratings] = await Promise.all([
    db.product.findMany({
      where: { status: 'active' },
      orderBy: { createdAt: 'desc' },
      include: {
        variants: { orderBy: { position: 'asc' } },
        images: { orderBy: { position: 'asc' }, take: 2 },
        collections: { select: { slug: true } },
      },
    }),
    db.orderItem.groupBy({
      by: ['productId'],
      where: { order: { createdAt: { gte: since }, status: { not: 'cancelled' } } },
      _sum: { quantity: true },
    }),
    db.review.groupBy({
      by: ['productId'],
      where: { status: 'published' },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);
  const salesBy = new Map(sales.map((s) => [s.productId, s._sum.quantity ?? 0]));
  const ratingBy = new Map(ratings.map((r) => [r.productId, r]));

  return products.map((p) => {
    const colours: ColourOption[] = [];
    for (const v of p.variants) {
      if (!colours.some((c) => c.name === v.colour)) colours.push({ name: v.colour, hex: v.colourHex });
    }
    const sizes = sortSizes([...new Set(p.variants.map((v) => v.size))]);
    const inStock = p.variants.filter((v) => v.stock > 0);
    const r = ratingBy.get(p.id);
    const cat = categoryByLabel(p.category);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      price: p.price,
      compareAt: p.compareAt,
      badge: p.badge,
      gender: p.gender,
      category: cat?.id ?? p.category.toLowerCase(),
      categoryLabel: cat?.label ?? p.category,
      subcategory: p.subcategory,
      colours,
      sizes,
      sizesInStock: sortSizes([...new Set(inStock.map((v) => v.size))]),
      colourSizesInStock: inStock.map((v) => `${v.colour}|${v.size}`),
      soldOut: inStock.length === 0,
      createdAt: p.createdAt.toISOString(),
      sales: salesBy.get(p.id) ?? 0,
      rating: r?._avg.rating ? Math.round(r._avg.rating * 10) / 10 : null,
      reviewCount: r?._count._all ?? 0,
      image: p.images[0]?.url ?? null,
      imageAlt: p.images[0]?.alt || p.name,
      hoverImage: p.images[1]?.url ?? null,
      collections: p.collections.map((c) => c.slug),
      search: [p.name, p.category, p.subcategory, p.tags, p.gender, ...colours.map((c) => c.name)].join(' ').toLowerCase(),
    };
  });
}

export const getCatalog = unstable_cache(loadCatalog, ['catalog-v1'], { tags: [CATALOG_TAG], revalidate: 600 });

// ---------------------------------------------------------------- product detail

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  description: string;
  details: string[];
  sizeFit: string;
  composition: string;
  care: string;
  price: number;
  compareAt: number | null;
  badge: string;
  gender: string;
  category: string;
  categoryLabel: string;
  subcategory: string;
  sku: string;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
  colours: {
    name: string;
    hex: string;
    images: { url: string; alt: string }[];
    sizes: { size: string; variantId: string; stock: number; sku: string }[];
  }[];
  images: { url: string; alt: string; colour: string }[];
  collections: { slug: string; name: string }[];
};

async function loadProduct(slug: string): Promise<ProductDetail | null> {
  const p = await db.product.findFirst({
    where: { slug, status: 'active' },
    include: {
      variants: { orderBy: { position: 'asc' } },
      images: { orderBy: { position: 'asc' } },
      collections: { select: { slug: true, name: true } },
    },
  });
  if (!p) return null;
  const colourNames: string[] = [];
  for (const v of p.variants) if (!colourNames.includes(v.colour)) colourNames.push(v.colour);
  const cat = categoryByLabel(p.category);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    details: p.details.split('\n').map((s) => s.trim()).filter(Boolean),
    sizeFit: p.sizeFit,
    composition: p.composition,
    care: p.care,
    price: p.price,
    compareAt: p.compareAt,
    badge: p.badge,
    gender: p.gender,
    category: cat?.id ?? p.category.toLowerCase(),
    categoryLabel: cat?.label ?? p.category,
    subcategory: p.subcategory,
    sku: p.sku,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    updatedAt: p.updatedAt.toISOString(),
    colours: colourNames.map((name) => {
      const vs = p.variants.filter((v) => v.colour === name);
      const own = p.images.filter((i) => i.colour === name);
      return {
        name,
        hex: vs[0]!.colourHex,
        images: (own.length ? own : p.images.filter((i) => !i.colour)).map((i) => ({ url: i.url, alt: i.alt || `${p.name} in ${name}` })),
        sizes: sortSizes(vs.map((v) => v.size)).map((size) => {
          const v = vs.find((x) => x.size === size)!;
          return { size, variantId: v.id, stock: v.stock, sku: v.sku };
        }),
      };
    }),
    images: p.images.map((i) => ({ url: i.url, alt: i.alt || p.name, colour: i.colour })),
    collections: p.collections,
  };
}

export function getProduct(slug: string) {
  return unstable_cache(() => loadProduct(slug), ['product-v1', slug], {
    tags: [CATALOG_TAG, productTag(slug)],
    revalidate: 600,
  })();
}

// ---------------------------------------------------------------- reviews

export type PublicReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  fit: number;
  sizeBought: string;
  usualSize: string;
  name: string;
  verified: boolean;
  helpfulYes: number;
  helpfulNo: number;
  reply: string;
  repliedAt: string | null;
  createdAt: string;
  photos: string[];
};

export type ReviewSummary = {
  average: number;
  count: number;
  distribution: { stars: number; count: number }[];
  fitAverage: number | null;
  fitCount: number;
  reviews: PublicReview[];
};

async function loadReviews(productId: string): Promise<ReviewSummary> {
  const rows = await db.review.findMany({
    where: { productId, status: 'published' },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { photos: { orderBy: { position: 'asc' } } },
  });
  const count = rows.length;
  const average = count ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
  const fits = rows.filter((r) => r.fit >= 1 && r.fit <= 5);
  return {
    average,
    count,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: rows.filter((r) => r.rating === stars).length })),
    fitAverage: fits.length ? fits.reduce((s, r) => s + r.fit, 0) / fits.length : null,
    fitCount: fits.length,
    reviews: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      fit: r.fit,
      sizeBought: r.sizeBought,
      usualSize: r.usualSize,
      name: r.name,
      verified: r.verified,
      helpfulYes: r.helpfulYes,
      helpfulNo: r.helpfulNo,
      reply: r.reply,
      repliedAt: r.repliedAt ? r.repliedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      photos: r.photos.map((p) => p.url),
    })),
  };
}

export function getReviews(productId: string) {
  return unstable_cache(() => loadReviews(productId), ['reviews-v1', productId], {
    tags: [REVIEWS_TAG, `reviews:${productId}`],
    revalidate: 600,
  })();
}

// ---------------------------------------------------------------- collections

export type CollectionSummary = { slug: string; name: string; description: string; tone: string; count: number; image: string; banner: string };

async function loadCollections(): Promise<CollectionSummary[]> {
  const rows = await db.collection.findMany({
    orderBy: { position: 'asc' },
    include: { _count: { select: { products: { where: { status: 'active' } } } } },
  });
  return rows.map((c) => ({ slug: c.slug, name: c.name, description: c.description, tone: c.tone, count: c._count.products, image: c.image, banner: c.banner }));
}

export const getCollections = unstable_cache(loadCollections, ['collections-v2'], { tags: [CATALOG_TAG], revalidate: 600 });
