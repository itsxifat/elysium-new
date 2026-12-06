import { NextResponse, type NextRequest } from 'next/server';
import { getCatalog } from '@/lib/catalog';
import { clientIp, memoryRateLimit } from '@/lib/rate-limit';

const ID = /^[a-z0-9]{10,40}$/;

// Current card details (name, price, photo) for products a shopper has looked at, so "Recently
// viewed" never shows a stale price or a photo address saved by an older version of the site.
// Served from the in-memory catalogue cache; no database work. Unknown or unlisted ids are left out.
export async function GET(request: NextRequest) {
  const ids = (request.nextUrl.searchParams.get('ids') ?? '')
    .split(',')
    .filter((id) => ID.test(id))
    .slice(0, 8);
  if (!ids.length) return NextResponse.json({ cards: [] });
  if (!memoryRateLimit(`cards:${await clientIp()}`, 120, 60).ok) {
    return NextResponse.json({ cards: [], error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '30' } });
  }
  const byId = new Map((await getCatalog()).map((p) => [p.id, p]));
  const cards = ids.flatMap((id) => {
    const p = byId.get(id);
    return p ? [{ id: p.id, slug: p.slug, name: p.name, price: p.price, image: p.image, tone: p.colours[0]?.hex ?? '#D9D5CE' }] : [];
  });
  return NextResponse.json({ cards }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
