import type { MetadataRoute } from 'next';
import { filterCatalog, getCatalog, getCollections } from '@/lib/catalog';
import { allShopPaths, parseShopSegments } from '@/lib/shop-scope';
import { absoluteUrl } from '@/lib/site';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [catalog, collections] = await Promise.all([getCatalog(), getCollections()]);
  const now = new Date();

  // Only listing pages that actually have products: empty pages are thin content.
  const listings = allShopPaths().filter((path) => {
    const scope = parseShopSegments(path.split('/').slice(2));
    if (!scope) return false;
    const { total } = filterCatalog(catalog, { gender: scope.gender, category: scope.category, subcategory: scope.subcategory, newOnly: scope.newOnly });
    return total > 0;
  });

  return [
    { url: absoluteUrl('/'), lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: absoluteUrl('/collections'), lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: absoluteUrl('/help'), changeFrequency: 'monthly', priority: 0.3 },
    ...listings.map((path) => ({
      url: absoluteUrl(path),
      lastModified: now,
      changeFrequency: 'daily' as const,
      priority: path.split('/').length <= 3 ? 0.8 : 0.6,
    })),
    ...collections
      .filter((c) => c.count > 0)
      .map((c) => ({ url: absoluteUrl(`/collections/${c.slug}`), lastModified: now, changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...catalog.map((p) => ({
      url: absoluteUrl(`/products/${p.slug}`),
      lastModified: new Date(p.createdAt),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
      images: p.image ? [absoluteUrl(p.image)] : undefined,
    })),
  ];
}
