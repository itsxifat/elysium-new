// Pure catalogue filtering and sorting, shared by the server (search, home page) and the
// shop pages' client-side filters, which work on the cached catalogue with no round trips.
import { sortSizes } from './taxonomy';

export type ColourOption = { name: string; hex: string };

export type CatalogEntry = {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAt: number | null;
  badge: string;
  gender: string;
  category: string; // taxonomy id, e.g. "outerwear"
  categoryLabel: string;
  subcategory: string;
  colours: ColourOption[];
  sizes: string[];
  sizesInStock: string[];
  colourSizesInStock: string[]; // "Black|M"
  soldOut: boolean;
  createdAt: string;
  sales: number;
  rating: number | null;
  reviewCount: number;
  image: string | null;
  imageAlt: string;
  hoverImage: string | null;
  collections: string[];
  search: string;
};

export type CatalogQuery = {
  gender?: string;
  category?: string;
  subcategory?: string;
  colours?: string[];
  sizes?: string[];
  inStock?: boolean;
  collection?: string;
  q?: string;
  newOnly?: boolean;
  price?: string;
  sort?: string;
};

export const PRICE_BANDS = [
  { id: 'under-4000', label: 'Under ৳4,000', min: 0, max: 400000 },
  { id: '4000-7000', label: '৳4,000 – ৳7,000', min: 400000, max: 700000 },
  { id: '7000-10000', label: '৳7,000 – ৳10,000', min: 700000, max: 1000000 },
  { id: 'over-10000', label: 'Over ৳10,000', min: 1000000, max: Infinity },
] as const;

export const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'newest', label: 'Newest' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'rating', label: 'Top rated' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];

export function filterCatalog(all: CatalogEntry[], q: CatalogQuery) {
  const terms = (q.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const newCutoff = Date.now() - 45 * 24 * 60 * 60 * 1000;

  // Facets reflect the page's scope (gender/category/collection) before colour/size filters.
  const scoped = all.filter(
    (p) =>
      (!q.gender || p.gender === q.gender || p.gender === 'unisex') &&
      (!q.category || p.category === q.category) &&
      (!q.subcategory || p.subcategory.toLowerCase() === q.subcategory.toLowerCase()) &&
      (!q.collection || p.collections.includes(q.collection)) &&
      (!q.newOnly || new Date(p.createdAt).getTime() >= newCutoff || p.badge === 'New') &&
      terms.every((t) => p.search.includes(t)),
  );

  const colourFacet = new Map<string, ColourOption & { count: number }>();
  const sizeFacet = new Map<string, number>();
  for (const p of scoped) {
    for (const c of p.colours) {
      const e = colourFacet.get(c.name) ?? { ...c, count: 0 };
      e.count += 1;
      colourFacet.set(c.name, e);
    }
    for (const s of p.sizes) sizeFacet.set(s, (sizeFacet.get(s) ?? 0) + 1);
  }

  let items = scoped.filter((p) => {
    if (q.colours?.length && !p.colours.some((c) => q.colours!.includes(c.name))) return false;
    if (q.sizes?.length && !p.sizes.some((s) => q.sizes!.includes(s))) return false;
    if (q.price) {
      const band = PRICE_BANDS.find((b) => b.id === q.price);
      if (band && (p.price < band.min || p.price >= band.max)) return false;
    }
    if (q.inStock) {
      const wanted = p.colourSizesInStock.filter((cs) => {
        const [colour, size] = cs.split('|');
        return (!q.colours?.length || q.colours.includes(colour!)) && (!q.sizes?.length || q.sizes.includes(size!));
      });
      if (!wanted.length) return false;
    }
    return true;
  });

  const byNew = (a: CatalogEntry, b: CatalogEntry) => b.createdAt.localeCompare(a.createdAt);
  switch (q.sort) {
    case 'newest':
      items = [...items].sort(byNew);
      break;
    case 'price-asc':
      items = [...items].sort((a, b) => a.price - b.price);
      break;
    case 'price-desc':
      items = [...items].sort((a, b) => b.price - a.price);
      break;
    case 'rating':
      items = [...items].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviewCount - a.reviewCount);
      break;
    default:
      // Featured: in-stock first, then best sellers, then newest.
      items = [...items].sort((a, b) => Number(a.soldOut) - Number(b.soldOut) || b.sales - a.sales || byNew(a, b));
  }

  return {
    items,
    total: items.length,
    facets: {
      colours: [...colourFacet.values()].sort((a, b) => b.count - a.count),
      sizes: sortSizes([...sizeFacet.keys()]),
    },
  };
}
