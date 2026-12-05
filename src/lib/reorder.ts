import 'server-only';
import { Prisma } from '@prisma/client';
import { db } from './db';

// Reorder suggestions from recent sales velocity, the supplier's lead time and what's already
// on order. A variant needs reordering when stock plus incoming won't last through the lead
// time plus a week of safety, or has fallen to its reorder point.

export const VELOCITY_DAYS = 30;
export const SAFETY_DAYS = 7;
export const COVER_DAYS = 30; // how long a reorder should last once it arrives

export type StockRow = {
  id: string;
  productId: string;
  product: string;
  productStatus: string;
  colour: string;
  colourHex: string;
  size: string;
  sku: string;
  stock: number;
  reorderPoint: number;
  reorderQty: number;
  cost: number;
  supplierId: string | null;
  supplier: string | null;
  leadTime: number;
  sold: number; // units in the last VELOCITY_DAYS
  incoming: number; // on open purchase orders
  waiting: number; // customers waiting for a restock
};

export type Planned = StockRow & { perDay: number; cover: number | null; suggest: number; reason: string | null };

export function plan(r: StockRow): Planned {
  const perDay = r.sold / VELOCITY_DAYS;
  const cover = perDay > 0 ? r.stock / perDay : null;
  const available = r.stock + r.incoming;
  const needBy = perDay * (r.leadTime + SAFETY_DAYS);
  let reason: string | null = null;
  if (available <= r.reorderPoint) reason = r.stock <= 0 ? 'Sold out' : 'At reorder point';
  else if (perDay > 0 && available < needBy) reason = 'Runs out before a reorder would arrive';
  else if (r.waiting > 0 && r.stock <= 0 && r.incoming === 0) reason = 'Customers waiting';
  const target = Math.ceil(perDay * (r.leadTime + COVER_DAYS)) + r.reorderPoint;
  const suggest = reason ? Math.max(r.reorderQty, target - available) : 0;
  return { ...r, perDay, cover, suggest, reason };
}

export async function stockRows(where: Prisma.Sql = Prisma.empty): Promise<StockRow[]> {
  const since = new Date(Date.now() - VELOCITY_DAYS * 86_400_000);
  return db.$queryRaw<StockRow[]>`
    SELECT v."id", v."productId", p."name" AS product, p."status" AS "productStatus", v."colour", v."colourHex", v."size", v."sku",
           v."stock", v."reorderPoint", v."reorderQty", COALESCE(p."cost", 0)::int AS cost,
           p."supplierId", s."name" AS supplier, COALESCE(s."leadTimeDays", 14)::int AS "leadTime",
           COALESCE(sold.n, 0)::int AS sold, COALESCE(inc.n, 0)::int AS incoming, COALESCE(w.n, 0)::int AS waiting
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    LEFT JOIN "Supplier" s ON s."id" = p."supplierId"
    LEFT JOIN (
      SELECT i."variantId", SUM(i."quantity" - i."returnedQty") AS n FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE o."createdAt" >= ${since} AND o."status" <> 'cancelled' GROUP BY 1
    ) sold ON sold."variantId" = v."id"
    LEFT JOIN (
      SELECT l."variantId", SUM(l."quantity" - l."received") AS n FROM "PurchaseOrderLine" l JOIN "PurchaseOrder" po ON po."id" = l."poId"
      WHERE po."status" IN ('ordered', 'partial') GROUP BY 1
    ) inc ON inc."variantId" = v."id"
    LEFT JOIN (SELECT "variantId", COUNT(*) AS n FROM "StockAlert" WHERE "notifiedAt" IS NULL GROUP BY 1) w ON w."variantId" = v."id"
    WHERE p."status" <> 'archived' ${where}
    ORDER BY p."name", v."position"`;
}

/** Every variant that should be reordered now, most urgent first. */
export async function reorderSuggestions(): Promise<Planned[]> {
  const rows = (await stockRows()).filter((r) => r.productStatus === 'active').map(plan);
  return rows.filter((r) => r.reason).sort((a, b) => (a.cover ?? (a.stock <= 0 ? -1 : 1e9)) - (b.cover ?? (b.stock <= 0 ? -1 : 1e9)));
}
