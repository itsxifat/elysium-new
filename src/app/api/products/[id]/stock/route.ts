import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Live stock for a product page. The page itself is cached; this tiny call keeps size
// availability accurate. A short shared cache absorbs traffic spikes on popular pieces.
export async function GET(_request: Request, ctx: RouteContext<'/api/products/[id]/stock'>) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return NextResponse.json({ stock: {} }, { status: 404 });
  const variants = await db.variant.findMany({
    where: { productId: id, product: { status: 'active' } },
    select: { id: true, stock: true },
  });
  return NextResponse.json(
    { stock: Object.fromEntries(variants.map((v) => [v.id, v.stock])) },
    { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60' } },
  );
}
