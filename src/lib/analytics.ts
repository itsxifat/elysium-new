import 'server-only';
import { db } from './db';
import { divisionOf } from './bd';
import { startOfDhakaDay } from './utils';

// Store analytics, computed from orders (the source of truth for money) and the cookieless
// traffic counters. All days and hours are Dhaka time; cancelled orders never count as sales.

const DAY = 86_400_000;
const DHAKA = 6 * 3_600_000;

export const PERIODS = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '12m', label: '12 months', days: 365 },
] as const;
export type PeriodId = (typeof PERIODS)[number]['id'];

export type Range = {
  id: PeriodId;
  label: string;
  monthly: boolean;
  start: Date;
  end: Date;
  prevStart: Date;
  /** Bucket labels (days or months) for the current period. */
  buckets: { key: string; label: string }[];
};

/** "2026-12-03" for a Dhaka calendar day. */
export const dhakaKey = (d: Date) => new Date(d.getTime() + DHAKA).toISOString().slice(0, 10);

const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monFmt = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });

/** A period ending now, starting at a Dhaka midnight (or the 1st of a month), plus the equal period before it. */
export function rangeFor(id: string | undefined, now = new Date()): Range {
  const p = PERIODS.find((x) => x.id === id) ?? PERIODS[1];
  const monthly = p.id === '12m';
  const today = startOfDhakaDay(now);
  let start: Date;
  const buckets: Range['buckets'] = [];
  if (monthly) {
    const local = new Date(today.getTime() + DHAKA);
    const first = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 11, 1);
    start = new Date(first - DHAKA);
    for (let i = 0; i < 12; i++) {
      const m = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 11 + i, 1));
      buckets.push({ key: m.toISOString().slice(0, 7), label: monFmt.format(m) });
    }
  } else {
    start = new Date(today.getTime() - (p.days - 1) * DAY);
    for (let i = 0; i < p.days; i++) {
      const d = new Date(start.getTime() + i * DAY + DHAKA);
      buckets.push({ key: d.toISOString().slice(0, 10), label: dayFmt.format(d) });
    }
  }
  const end = now;
  const prevStart = new Date(start.getTime() - (end.getTime() - start.getTime()));
  return { id: p.id, label: p.label, monthly, start, end, prevStart, buckets };
}

export function change(now: number, before: number): { text: string; good: boolean | null } {
  if (!before) return { text: now ? 'New' : '—', good: null };
  const pct = ((now - before) / before) * 100;
  return { text: `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`, good: Math.abs(pct) < 0.05 ? null : pct > 0 };
}

// ------------------------------------------------------------------ queries

type Totals = { revenue: number; orders: number; units: number; customers: number; refunds: number; cod: number; vat: number; cost: number };

async function totals(from: Date, to: Date): Promise<Totals> {
  const [o, u] = await Promise.all([
    db.$queryRaw<{ revenue: number; orders: number; customers: number; refunds: number; cod: number; vat: number }[]>`
      SELECT COALESCE(SUM("total" - "refundedTotal"), 0)::float8 AS revenue, COUNT(*)::int AS orders,
             COUNT(DISTINCT "email")::int AS customers, COALESCE(SUM("refundedTotal"), 0)::float8 AS refunds,
             COUNT(*) FILTER (WHERE "paymentType" = 'cod')::int AS cod, COALESCE(SUM("vatTotal"), 0)::float8 AS vat
      FROM "Order" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} AND "status" <> 'cancelled'`,
    db.$queryRaw<{ units: number; cost: number }[]>`
      SELECT COALESCE(SUM(i."quantity" - i."returnedQty"), 0)::int AS units,
             COALESCE(SUM((i."quantity" - i."returnedQty") * COALESCE(p."cost", 0)), 0)::float8 AS cost
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" LEFT JOIN "Product" p ON p."id" = i."productId"
      WHERE o."createdAt" >= ${from} AND o."createdAt" < ${to} AND o."status" <> 'cancelled'`,
  ]);
  return { ...o[0]!, ...u[0]! };
}

async function newCustomers(from: Date, to: Date): Promise<number> {
  const r = await db.$queryRaw<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM (
      SELECT "email", MIN("createdAt") AS first FROM "Order" WHERE "status" <> 'cancelled' GROUP BY "email"
    ) f WHERE f.first >= ${from} AND f.first < ${to}`;
  return r[0]!.n;
}

type Traffic = { sessions: number; pageviews: number; productViews: number; addToBags: number; checkouts: number };

async function traffic(from: Date, to: Date): Promise<Traffic> {
  const r = await db.$queryRaw<Traffic[]>`
    SELECT COALESCE(SUM("sessions"), 0)::int AS sessions, COALESCE(SUM("pageviews"), 0)::int AS pageviews,
           COALESCE(SUM("productViews"), 0)::int AS "productViews", COALESCE(SUM("addToBags"), 0)::int AS "addToBags",
           COALESCE(SUM("checkouts"), 0)::int AS checkouts
    FROM "TrafficDaily" WHERE "day" >= ${dhakaKey(from)}::date AND "day" <= ${dhakaKey(new Date(to.getTime() - 1))}::date`;
  return r[0]!;
}

/** Revenue, orders and sessions per bucket, for the period and the one before it (aligned by position). */
/** Revenue, orders and sessions per day (or month) of the period, each beside the same bucket of the period before. */
export async function trendSeries(r: Range) {
  const unit = r.monthly ? 'month' : 'day';
  const [orders, sessions] = await Promise.all([
    db.$queryRaw<{ k: string; revenue: number; orders: number }[]>`
      SELECT to_char(date_trunc(${unit}, "createdAt" + interval '6 hours'), ${r.monthly ? 'YYYY-MM' : 'YYYY-MM-DD'}) AS k,
             SUM("total" - "refundedTotal")::float8 AS revenue, COUNT(*)::int AS orders
      FROM "Order" WHERE "createdAt" >= ${r.prevStart} AND "createdAt" < ${r.end} AND "status" <> 'cancelled' GROUP BY 1`,
    db.$queryRaw<{ k: string; sessions: number }[]>`
      SELECT to_char(date_trunc(${unit}, "day"), ${r.monthly ? 'YYYY-MM' : 'YYYY-MM-DD'}) AS k, SUM("sessions")::int AS sessions
      FROM "TrafficDaily" WHERE "day" >= ${dhakaKey(r.prevStart)}::date GROUP BY 1`,
  ]);
  const o = new Map(orders.map((x) => [x.k, x]));
  const s = new Map(sessions.map((x) => [x.k, x.sessions]));
  // The previous period's buckets, same count, immediately before.
  const prevKeys = r.buckets.map((_, i) => {
    if (r.monthly) {
      const [y, m] = r.buckets[0]!.key.split('-').map(Number);
      return new Date(Date.UTC(y!, m! - 1 - 12 + i, 1)).toISOString().slice(0, 7);
    }
    const first = new Date(`${r.buckets[0]!.key}T00:00:00Z`).getTime();
    return new Date(first - r.buckets.length * DAY + i * DAY).toISOString().slice(0, 10);
  });
  return r.buckets.map((b, i) => ({
    label: b.label,
    revenue: o.get(b.key)?.revenue ?? 0,
    orders: o.get(b.key)?.orders ?? 0,
    sessions: s.get(b.key) ?? 0,
    prevRevenue: o.get(prevKeys[i]!)?.revenue ?? 0,
  }));
}

async function bySource(r: Range) {
  const [t, o] = await Promise.all([
    db.$queryRaw<{ source: string; sessions: number }[]>`
      SELECT "source", SUM("sessions")::int AS sessions FROM "TrafficDaily"
      WHERE "day" >= ${dhakaKey(r.start)}::date GROUP BY 1`,
    db.$queryRaw<{ source: string; orders: number; revenue: number }[]>`
      SELECT "source", COUNT(*)::int AS orders, SUM("total" - "refundedTotal")::float8 AS revenue FROM "Order"
      WHERE "createdAt" >= ${r.start} AND "status" <> 'cancelled' GROUP BY 1`,
  ]);
  return { sessions: t, orders: o };
}

async function byDevice(r: Range) {
  const [t, o] = await Promise.all([
    db.$queryRaw<{ device: string; sessions: number }[]>`
      SELECT "device", SUM("sessions")::int AS sessions FROM "TrafficDaily" WHERE "day" >= ${dhakaKey(r.start)}::date GROUP BY 1`,
    db.$queryRaw<{ device: string; orders: number; revenue: number }[]>`
      SELECT "device", COUNT(*)::int AS orders, SUM("total" - "refundedTotal")::float8 AS revenue FROM "Order"
      WHERE "createdAt" >= ${r.start} AND "status" <> 'cancelled' GROUP BY 1`,
  ]);
  return { sessions: t, orders: o };
}

async function geography(r: Range) {
  const rows = await db.$queryRaw<{ district: string; orders: number; revenue: number }[]>`
    SELECT "shipRegion" AS district, COUNT(*)::int AS orders, SUM("total" - "refundedTotal")::float8 AS revenue FROM "Order"
    WHERE "createdAt" >= ${r.start} AND "status" <> 'cancelled' GROUP BY 1 ORDER BY 3 DESC`;
  const divisions = new Map<string, { orders: number; revenue: number }>();
  for (const x of rows) {
    const d = divisionOf(x.district) ?? 'Other';
    const cur = divisions.get(d) ?? { orders: 0, revenue: 0 };
    cur.orders += x.orders;
    cur.revenue += x.revenue;
    divisions.set(d, cur);
  }
  return {
    districts: rows,
    divisions: [...divisions].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue),
  };
}

async function payments(r: Range) {
  const [mix, refused] = await Promise.all([
    db.$queryRaw<{ type: string; orders: number; revenue: number }[]>`
      SELECT "paymentType" AS type, COUNT(*)::int AS orders, SUM("total" - "refundedTotal")::float8 AS revenue FROM "Order"
      WHERE "createdAt" >= ${r.start} AND "status" <> 'cancelled' GROUP BY 1 ORDER BY 3 DESC`,
    db.$queryRaw<{ cod: number; refused: number }[]>`
      SELECT COUNT(*) FILTER (WHERE "paymentType" = 'cod')::int AS cod,
             COUNT(*) FILTER (WHERE "paymentType" = 'cod' AND "status" = 'cancelled' AND "fulfilledAt" IS NOT NULL)::int AS refused
      FROM "Order" WHERE "createdAt" >= ${r.start}`,
  ]);
  return { mix, cod: refused[0]!.cod, refused: refused[0]!.refused };
}

async function customerMix(r: Range) {
  const rows = await db.$queryRaw<{ first: boolean; orders: number; revenue: number }[]>`
    SELECT (o."createdAt" = f.first) AS first, COUNT(*)::int AS orders, SUM(o."total" - o."refundedTotal")::float8 AS revenue
    FROM "Order" o JOIN (SELECT "email", MIN("createdAt") AS first FROM "Order" WHERE "status" <> 'cancelled' GROUP BY "email") f ON f."email" = o."email"
    WHERE o."createdAt" >= ${r.start} AND o."status" <> 'cancelled' GROUP BY 1`;
  const get = (first: boolean) => rows.find((x) => x.first === first) ?? { orders: 0, revenue: 0 };
  return { first: get(true), repeat: get(false) };
}

async function products(r: Range) {
  const [sales, views, names] = await Promise.all([
    db.$queryRaw<{ productId: string; units: number; revenue: number; returned: number }[]>`
      SELECT i."productId", SUM(i."quantity")::int AS units, SUM(i."price" * (i."quantity" - i."returnedQty"))::float8 AS revenue,
             SUM(i."returnedQty")::int AS returned
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE o."createdAt" >= ${r.start} AND o."status" <> 'cancelled' AND i."productId" IS NOT NULL GROUP BY 1`,
    db.$queryRaw<{ productId: string; views: number; addToBags: number }[]>`
      SELECT "productId", SUM("views")::int AS views, SUM("addToBags")::int AS "addToBags" FROM "ProductDaily"
      WHERE "day" >= ${dhakaKey(r.start)}::date GROUP BY 1`,
    db.product.findMany({ where: { status: { not: 'archived' } }, select: { id: true, name: true, category: true, cost: true, price: true } }),
  ]);
  const s = new Map(sales.map((x) => [x.productId, x]));
  const v = new Map(views.map((x) => [x.productId, x]));
  return names
    .map((p) => {
      const a = s.get(p.id);
      const b = v.get(p.id);
      const units = a?.units ?? 0;
      const viewsN = b?.views ?? 0;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        views: viewsN,
        addToBags: b?.addToBags ?? 0,
        units,
        revenue: a?.revenue ?? 0,
        returned: a?.returned ?? 0,
        margin: p.cost != null && p.price ? (p.price - p.cost) / p.price : null,
        conversion: viewsN ? units / viewsN : 0,
      };
    })
    .sort((x, y) => y.revenue - x.revenue);
}

/** Orders by Dhaka weekday (0 = Sunday) and hour. */
async function heatmap(r: Range) {
  const rows = await db.$queryRaw<{ dow: number; hour: number; orders: number }[]>`
    SELECT EXTRACT(dow FROM "createdAt" + interval '6 hours')::int AS dow, EXTRACT(hour FROM "createdAt" + interval '6 hours')::int AS hour,
           COUNT(*)::int AS orders
    FROM "Order" WHERE "createdAt" >= ${r.start} AND "status" <> 'cancelled' GROUP BY 1, 2`;
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const x of rows) grid[x.dow]![x.hour] = x.orders;
  return grid;
}

/** Monthly cohorts by first order: how many came back in each following month. Last 6 cohorts. */
async function cohorts(now: Date) {
  const local = new Date(now.getTime() + DHAKA);
  const since = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 5, 1)).toISOString().slice(0, 10);
  const rows = await db.$queryRaw<{ cohort: string; k: number; n: number }[]>`
    WITH firsts AS (
      SELECT "email", date_trunc('month', MIN("createdAt") + interval '6 hours') AS cohort FROM "Order" WHERE "status" <> 'cancelled' GROUP BY "email"
    ), active AS (
      SELECT DISTINCT "email", date_trunc('month', "createdAt" + interval '6 hours') AS m FROM "Order" WHERE "status" <> 'cancelled'
    )
    SELECT to_char(f.cohort, 'YYYY-MM') AS cohort,
           ((EXTRACT(year FROM a.m) - EXTRACT(year FROM f.cohort)) * 12 + EXTRACT(month FROM a.m) - EXTRACT(month FROM f.cohort))::int AS k,
           COUNT(*)::int AS n
    FROM firsts f JOIN active a ON a."email" = f."email"
    WHERE f.cohort >= ${since}::timestamp GROUP BY 1, 2 ORDER BY 1, 2`;
  const map = new Map<string, number[]>();
  for (const x of rows) {
    const arr = map.get(x.cohort) ?? Array<number>(6).fill(0);
    if (x.k < 6) arr[x.k] = x.n;
    map.set(x.cohort, arr);
  }
  return [...map].map(([key, counts]) => {
    const [y, m] = key.split('-').map(Number);
    const label = monFmt.format(new Date(Date.UTC(y!, m! - 1, 1)));
    const age = (local.getUTCFullYear() - y!) * 12 + (local.getUTCMonth() + 1 - m!);
    return { key, label, size: counts[0]!, counts, age };
  });
}

async function returns(r: Range) {
  return db.$queryRaw<{ reason: string; requests: number; refunded: number }[]>`
    SELECT "reason", COUNT(*)::int AS requests, COALESCE(SUM("refundAmount") FILTER (WHERE "status" = 'refunded'), 0)::float8 AS refunded
    FROM "ReturnRequest" WHERE "createdAt" >= ${r.start} GROUP BY 1 ORDER BY 2 DESC`;
}

export async function getAnalytics(r: Range) {
  const [cur, prev, trafficCur, trafficPrev, newCur, newPrev, points, sources, devices, geo, pay, mix, prods, heat, coh, ret] = await Promise.all([
    totals(r.start, r.end),
    totals(r.prevStart, r.start),
    traffic(r.start, r.end),
    traffic(r.prevStart, r.start),
    newCustomers(r.start, r.end),
    newCustomers(r.prevStart, r.start),
    trendSeries(r),
    bySource(r),
    byDevice(r),
    geography(r),
    payments(r),
    customerMix(r),
    products(r),
    heatmap(r),
    cohorts(r.end),
    returns(r),
  ]);
  return { cur, prev, trafficCur, trafficPrev, newCur, newPrev, points, sources, devices, geo, pay, mix, prods, heat, coh, ret };
}
