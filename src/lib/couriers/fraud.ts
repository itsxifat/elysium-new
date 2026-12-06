import 'server-only';
import type { FraudCheck } from '@prisma/client';
import { COURIERS, COURIER_LABELS, fraudLevel, type Courier, type FraudLevel } from '@/lib/courier-meta';
import { db } from '@/lib/db';
import { normalizeBdMobile } from '@/lib/bd';
import { unseal } from '@/lib/secrets';
import { CourierError, call, localMobile, num, pick, str, withAccount, type Secrets } from './core';
import { CLIENTS } from './index';
import { getCourierConfig } from './routing';

// Delivery history for a mobile number: our own orders, plus each courier's record across every
// merchant (Steadfast, Pathao, CarryBee), plus BD Courier's combined lookup when a key is saved.
// Courier answers are cached for a day; a refused login isn't retried until its keys change.

const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

export type OurHistory = { orders: number; delivered: number; cancelled: number; returned: number; open: number; spent: number; firstAt: Date | null };

export type SourceRow = {
  source: string;
  label: string;
  total: number;
  delivered: number;
  cancelled: number;
  level: FraudLevel;
  error: string;
  checkedAt: Date | null;
  via: string;
};

export type FraudReport = {
  phone: string;
  ours: OurHistory;
  rows: SourceRow[];
  /** Courier sources that could be checked but haven't been yet (or are stale). */
  pending: string[];
  combined: { total: number; delivered: number; cancelled: number; level: FraudLevel };
  configured: boolean;
};

export async function ourHistory(phone: string, excludeOrderId?: string): Promise<OurHistory> {
  const last10 = phone.replace(/\D/g, '').slice(-10);
  const orders = await db.order.findMany({
    where: { shipPhone: { endsWith: last10 }, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}) },
    select: { status: true, fulfilledAt: true, total: true, refundedTotal: true, createdAt: true, shipments: { where: { status: 'returned' }, select: { id: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const h: OurHistory = { orders: orders.length, delivered: 0, cancelled: 0, returned: 0, open: 0, spent: 0, firstAt: orders[0]?.createdAt ?? null };
  for (const o of orders) {
    if (o.status === 'delivered') {
      h.delivered++;
      h.spent += o.total - o.refundedTotal;
    } else if (o.status === 'cancelled' && o.fulfilledAt) h.returned++;
    else if (o.status === 'cancelled') h.cancelled++;
    else if (o.shipments.length) h.returned++;
    else h.open++;
  }
  return h;
}

type Source = Courier | 'bdcourier';

export async function sourcesReady(): Promise<{ list: Source[]; stamp: Map<Source, Date> }> {
  const [accounts, cfg] = await Promise.all([db.courierAccount.findMany(), getCourierConfig()]);
  const list: Source[] = [];
  const stamp = new Map<Source, Date>();
  for (const a of accounts) {
    if (!COURIERS.includes(a.provider as Courier) || !a.secrets) continue;
    const secrets = await unseal<Secrets>(a.secrets, {});
    const c = a.provider as Courier;
    if (CLIENTS[c].canCheckFraud({ provider: c, sandbox: a.sandbox, secrets, session: {}, storeId: a.storeId })) {
      list.push(c);
      stamp.set(c, a.secretsAt);
    }
  }
  if (cfg.bdCourierKey) {
    list.push('bdcourier');
    stamp.set('bdcourier', cfg.updatedAt);
  }
  return { list, stamp };
}

async function runBdCourier(phone: string): Promise<{ total: number; delivered: number; cancelled: number; detail: Record<string, unknown> }> {
  const cfg = await getCourierConfig();
  const key = await unseal<string>(cfg.bdCourierKey, '');
  if (!key) throw new CourierError('Add a BD Courier API key in Couriers.', 'setup');
  const r = await call('https://api.bdcourier.com/courier-check', { json: { phone }, headers: { Authorization: `Bearer ${key}` } });
  if (r.status === 401 || r.status === 403) throw new CourierError('BD Courier refused the API key.', 'auth');
  const data = pick(r.data, 'data') as Record<string, Record<string, unknown>> | undefined;
  if (r.status !== 200 || !data) throw new CourierError(str(pick(r.data, 'message', 'error')) || 'BD Courier didn’t return a history.', 'server');
  const couriers: Record<string, { name: string; total: number; delivered: number; cancelled: number }> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === 'summary' || !v || typeof v !== 'object') continue;
    const total = num(v.total_parcel) ?? 0;
    const delivered = num(v.success_parcel) ?? 0;
    couriers[k] = { name: str(v.name) || k, total, delivered, cancelled: num(v.cancelled_parcel) ?? Math.max(0, total - delivered) };
  }
  const s = data.summary ?? {};
  return { total: num(s.total_parcel) ?? 0, delivered: num(s.success_parcel) ?? 0, cancelled: num(s.cancelled_parcel) ?? 0, detail: { couriers } };
}

async function runSource(source: Source, phone11: string) {
  if (source === 'bdcourier') return runBdCourier(phone11);
  return withAccount(source, (ctx) => CLIENTS[source].fraud(ctx, phone11));
}

/**
 * Builds the report. refresh: 'cached' reads only what's stored; 'stale' re-asks sources older than a
 * day (and failures older than an hour); 'force' asks every source again.
 */
export async function fraudReport(rawPhone: string, refresh: 'cached' | 'stale' | 'force' = 'cached', excludeOrderId?: string): Promise<FraudReport | null> {
  const phone = normalizeBdMobile(rawPhone);
  if (!phone) return null;
  const [{ list, stamp }, ours] = await Promise.all([sourcesReady(), ourHistory(phone, excludeOrderId)]);
  const cached = new Map((await db.fraudCheck.findMany({ where: { phone } })).map((c) => [c.source as Source, c]));

  const due = (s: Source) => {
    const c = cached.get(s);
    if (!c) return true;
    if (refresh === 'force') return true;
    if (c.error.startsWith('auth:') && c.checkedAt > (stamp.get(s) ?? new Date(0))) return false; // keys unchanged since the refusal
    return Date.now() - c.checkedAt.getTime() > (c.error ? HOUR : DAY);
  };
  const toRun = refresh === 'cached' ? [] : list.filter(due);
  if (toRun.length) {
    const phone11 = localMobile(phone);
    const results = await Promise.all(
      toRun.map(async (s) => {
        try {
          const r = await Promise.race([runSource(s, phone11), new Promise<never>((_, rej) => setTimeout(() => rej(new CourierError('No answer within 20 seconds.', 'network')), 20_000))]);
          return { s, data: { total: r.total, delivered: r.delivered, cancelled: r.cancelled, detail: (r.detail ?? undefined) as object | undefined, error: '' } };
        } catch (e) {
          const kind = e instanceof CourierError ? e.kind : 'server';
          const msg = e instanceof Error ? e.message : 'Check failed';
          if (!(e instanceof CourierError)) console.error('[fraud] check failed', s, e);
          return { s, data: { total: 0, delivered: 0, cancelled: 0, detail: undefined, error: `${kind}:${msg}`.slice(0, 300) } };
        }
      }),
    );
    for (const { s, data } of results) {
      const row = await db.fraudCheck.upsert({
        where: { phone_source: { phone, source: s } },
        create: { phone, source: s, ...data, detail: data.detail ?? undefined, checkedAt: new Date() },
        update: { ...data, detail: data.detail ?? undefined, checkedAt: new Date() },
      });
      cached.set(s, row);
    }
  }
  return assemble(phone, ours, list, cached);
}

function assemble(phone: string, ours: OurHistory, list: Source[], cached: Map<Source, FraudCheck>): FraudReport {
  const rows: SourceRow[] = [];
  const bd = cached.get('bdcourier');
  const bdCouriers = (!bd?.error && (bd?.detail as { couriers?: Record<string, { name: string; total: number; delivered: number; cancelled: number }> } | null)?.couriers) || {};
  const pending: string[] = [];

  for (const c of COURIERS) {
    const own = cached.get(c);
    const fromBd = bdCouriers[c];
    if (own && !own.error) {
      rows.push({ source: c, label: COURIER_LABELS[c], total: own.total, delivered: own.delivered, cancelled: own.cancelled, level: fraudLevel(own.delivered, own.cancelled), error: '', checkedAt: own.checkedAt, via: '' });
    } else if (fromBd) {
      rows.push({ source: c, label: COURIER_LABELS[c], total: fromBd.total, delivered: fromBd.delivered, cancelled: fromBd.cancelled, level: fraudLevel(fromBd.delivered, fromBd.cancelled), error: '', checkedAt: bd!.checkedAt, via: 'BD Courier' });
    } else if (own) {
      rows.push({ source: c, label: COURIER_LABELS[c], total: 0, delivered: 0, cancelled: 0, level: 'new', error: own.error.replace(/^\w+:/, ''), checkedAt: own.checkedAt, via: '' });
    } else if (list.includes(c)) pending.push(c);
  }
  for (const [k, v] of Object.entries(bdCouriers)) {
    if ((COURIERS as readonly string[]).includes(k) || !v.total) continue;
    rows.push({ source: k, label: v.name.replace(/^\w/, (x) => x.toUpperCase()), total: v.total, delivered: v.delivered, cancelled: v.cancelled, level: fraudLevel(v.delivered, v.cancelled), error: '', checkedAt: bd!.checkedAt, via: 'BD Courier' });
  }
  if (bd?.error) rows.push({ source: 'bdcourier', label: 'BD Courier', total: 0, delivered: 0, cancelled: 0, level: 'new', error: bd.error.replace(/^\w+:/, ''), checkedAt: bd.checkedAt, via: '' });
  else if (!bd && list.includes('bdcourier')) pending.push('bdcourier');

  const ok = rows.filter((r) => !r.error);
  const delivered = ok.reduce((n, r) => n + r.delivered, 0);
  const cancelled = ok.reduce((n, r) => n + r.cancelled, 0);
  return {
    phone,
    ours,
    rows,
    pending,
    combined: { total: delivered + cancelled, delivered, cancelled, level: fraudLevel(delivered + ours.delivered, cancelled + ours.returned) },
    configured: list.length > 0,
  };
}
