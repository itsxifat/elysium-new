import 'server-only';
import { Prisma } from '@prisma/client';
import { db } from './db';
import type { Device, TrackEvent, TrafficSource } from './track';

// First-party analytics, server side. Beacons only bump in-memory counters; every ~10 seconds the
// counters are added to the daily tables in one statement each. Heavy traffic costs two upserts
// per instance per flush, not one write per page view. No IPs, cookies or user ids are stored.

type TrafficCounts = { sessions: number; pageviews: number; productViews: number; addToBags: number; checkouts: number };
type ProductCounts = { views: number; addToBags: number };

let traffic = new Map<string, TrafficCounts>(); // "YYYY-MM-DD|source|device"
let products = new Map<string, ProductCounts>(); // "YYYY-MM-DD|productId"
let lastFlush = Date.now();
let flushing: Promise<void> | null = null;

const FLUSH_MS = 10_000;
const MAX_KEYS = 50_000; // memory cap if the database is unreachable for a long time

/** Today's date in Dhaka, as YYYY-MM-DD. */
function dhakaDay(now = Date.now()): string {
  return new Date(now + 6 * 3_600_000).toISOString().slice(0, 10);
}

export function record(e: { event: TrackEvent; source: TrafficSource; device: Device; newSession: boolean; productId?: string }) {
  if (traffic.size > MAX_KEYS || products.size > MAX_KEYS) return;
  const day = dhakaDay();
  const key = `${day}|${e.source}|${e.device}`;
  const t = traffic.get(key) ?? { sessions: 0, pageviews: 0, productViews: 0, addToBags: 0, checkouts: 0 };
  if (e.newSession) t.sessions++;
  if (e.event === 'pv') t.pageviews++;
  if (e.event === 'product') t.productViews++;
  if (e.event === 'bag') t.addToBags++;
  if (e.event === 'checkout') t.checkouts++;
  traffic.set(key, t);

  if (e.productId && (e.event === 'product' || e.event === 'bag')) {
    const pk = `${day}|${e.productId}`;
    const p = products.get(pk) ?? { views: 0, addToBags: 0 };
    if (e.event === 'product') p.views++;
    else p.addToBags++;
    products.set(pk, p);
  }
}

async function write(t: Map<string, TrafficCounts>, p: Map<string, ProductCounts>) {
  if (t.size) {
    const rows = [...t].map(([k, c]) => {
      const [day, source, device] = k.split('|');
      return Prisma.sql`(${day}::date, ${source}, ${device}, ${c.sessions}, ${c.pageviews}, ${c.productViews}, ${c.addToBags}, ${c.checkouts})`;
    });
    await db.$executeRaw`
      INSERT INTO "TrafficDaily" ("day", "source", "device", "sessions", "pageviews", "productViews", "addToBags", "checkouts")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("day", "source", "device") DO UPDATE SET
        "sessions" = "TrafficDaily"."sessions" + EXCLUDED."sessions",
        "pageviews" = "TrafficDaily"."pageviews" + EXCLUDED."pageviews",
        "productViews" = "TrafficDaily"."productViews" + EXCLUDED."productViews",
        "addToBags" = "TrafficDaily"."addToBags" + EXCLUDED."addToBags",
        "checkouts" = "TrafficDaily"."checkouts" + EXCLUDED."checkouts"`;
  }
  if (p.size) {
    const rows = [...p].map(([k, c]) => {
      const [day, productId] = k.split('|');
      return Prisma.sql`(${day}::date, ${productId}, ${c.views}, ${c.addToBags})`;
    });
    await db.$executeRaw`
      INSERT INTO "ProductDaily" ("day", "productId", "views", "addToBags")
      VALUES ${Prisma.join(rows)}
      ON CONFLICT ("day", "productId") DO UPDATE SET
        "views" = "ProductDaily"."views" + EXCLUDED."views",
        "addToBags" = "ProductDaily"."addToBags" + EXCLUDED."addToBags"`;
  }
}

function merge<T extends Record<string, number>>(into: Map<string, T>, from: Map<string, T>) {
  for (const [k, v] of from) {
    const cur = into.get(k);
    if (!cur) into.set(k, v);
    else for (const f of Object.keys(v) as (keyof T)[]) (cur[f] as number) += v[f] as number;
  }
}

/** Writes the buffered counters if they're due (or `force`). Never throws. */
export function flush(force = false): Promise<void> {
  if (flushing) return flushing;
  if (!force && Date.now() - lastFlush < FLUSH_MS) return Promise.resolve();
  if (!traffic.size && !products.size) {
    lastFlush = Date.now();
    return Promise.resolve();
  }
  const t = traffic;
  const p = products;
  traffic = new Map();
  products = new Map();
  lastFlush = Date.now();
  flushing = write(t, p)
    .catch((err) => {
      // Put the counts back so they're written next time.
      merge(traffic, t);
      merge(products, p);
      console.error('[analytics] flush failed', err);
    })
    .finally(() => {
      flushing = null;
    });
  return flushing;
}

// On a long-running server, flush on a timer too, so quiet periods don't hold counts back.
const g = globalThis as unknown as { __elAnalyticsTimer?: ReturnType<typeof setInterval> };
if (!g.__elAnalyticsTimer && typeof setInterval === 'function') {
  g.__elAnalyticsTimer = setInterval(() => void flush(true), 15_000);
  g.__elAnalyticsTimer.unref?.();
}
