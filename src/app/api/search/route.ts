import { NextResponse, type NextRequest } from 'next/server';
import { filterCatalog, getCatalog } from '@/lib/catalog';
import { clientIp, memoryRateLimit } from '@/lib/rate-limit';

// Instant search for the header overlay. Served from the in-memory catalog cache, so it
// never touches the database; results are CDN-cacheable for a minute per query.
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ results: [], total: 0 });
  if (!memoryRateLimit(`search:${await clientIp()}`, 120, 60).ok) {
    return NextResponse.json({ results: [], total: 0, error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '30' } });
  }
  const { items, total } = filterCatalog(await getCatalog(), { q, sort: 'featured' });
  return NextResponse.json(
    {
      total,
      results: items.slice(0, 6).map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        category: p.categoryLabel,
        image: p.image,
        tone: p.colours[0]?.hex ?? '#D9D5CE',
      })),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  );
}
