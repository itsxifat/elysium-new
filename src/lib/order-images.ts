import { db } from '@/lib/db';

/**
 * Photos for order lines: each line gets its product's first photo in the colour that was ordered,
 * or the product's first photo when that colour has none. One query for any number of lines; a
 * line whose product has since been deleted gets null and shows its colour swatch instead.
 */
export async function orderItemImages(items: { id: string; productId: string | null; colour: string }[]) {
  const ids = [...new Set(items.map((i) => i.productId).filter((x): x is string => !!x))];
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  const images = await db.productImage.findMany({
    where: { productId: { in: ids } },
    orderBy: { position: 'asc' },
    select: { productId: true, url: true, colour: true },
  });
  for (const it of items) {
    const own = images.filter((im) => im.productId === it.productId);
    out.set(it.id, (own.find((im) => im.colour === it.colour) ?? own.find((im) => !im.colour) ?? own[0])?.url ?? null);
  }
  return out;
}
