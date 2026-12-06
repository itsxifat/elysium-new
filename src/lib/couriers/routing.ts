import 'server-only';
import type { CourierConfig, CourierRule } from '@prisma/client';
import { db } from '@/lib/db';
import { COURIER_LABELS, isCourier, type Courier, type RouteZone, type SplitShare } from '@/lib/courier-meta';
import { placeKey } from './places';

// Which courier carries an order. Rules are tried top to bottom and the first that matches wins.
// A rule with a split shares its orders by percentage: each order goes to the courier furthest
// below its share so far, so 60/40 stays exactly 60/40 over time rather than drifting by chance.

export type RoutableOrder = {
  shipRegion: string;
  shipCity: string;
  paymentType: string;
  shippingMethod: string;
  total: number;
};

export type Route = { courier: Courier | null; ruleId: string | null; reason: string };

export async function getCourierConfig(): Promise<CourierConfig> {
  return db.courierConfig.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

/** Couriers that are switched on and have keys saved. */
export async function enabledCouriers(): Promise<Set<Courier>> {
  const rows = await db.courierAccount.findMany({ where: { enabled: true, NOT: { secrets: '' } }, select: { provider: true } });
  return new Set(rows.map((r) => r.provider).filter(isCourier));
}

export function parseSplit(v: unknown): SplitShare[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => ({ courier: (x as { courier?: unknown }).courier, share: Number((x as { share?: unknown }).share) }))
    .filter((x): x is SplitShare => isCourier(x.courier) && Number.isFinite(x.share) && x.share > 0);
}

/** Dhaka city, Dhaka suburbs or outside Dhaka, from the district and the area the customer typed. */
export function routeZone(o: Pick<RoutableOrder, 'shipRegion' | 'shipCity'>, cfg: Pick<CourierConfig, 'suburbDistricts' | 'suburbAreas'>): RouteZone {
  const district = placeKey(o.shipRegion);
  if (cfg.suburbDistricts.some((d) => placeKey(d) === district)) return 'suburb';
  if (district !== 'dhaka') return 'outside';
  const area = placeKey(o.shipCity);
  const suburb = area && cfg.suburbAreas.some((a) => {
    const k = placeKey(a);
    return k.length >= 3 && (area === k || area.includes(k));
  });
  return suburb ? 'suburb' : 'dhaka';
}

export function ruleMatches(rule: CourierRule, o: RoutableOrder, zone: RouteZone): boolean {
  if (!rule.enabled) return false;
  if (rule.zones.length && !rule.zones.includes(zone)) return false;
  if (rule.districts.length && !rule.districts.some((d) => placeKey(d) === placeKey(o.shipRegion))) return false;
  if (rule.payments.length && !rule.payments.includes(o.paymentType === 'cod' ? 'cod' : 'prepaid')) return false;
  if (rule.methods.length && !rule.methods.includes(o.shippingMethod)) return false;
  if (rule.minTotal != null && o.total < rule.minTotal) return false;
  if (rule.maxTotal != null && o.total > rule.maxTotal) return false;
  return true;
}

export function splitLabel(split: SplitShare[]): string {
  const sum = split.reduce((n, s) => n + s.share, 0) || 1;
  return split.map((s) => `${Math.round((s.share / sum) * 100)}% ${COURIER_LABELS[s.courier]}`).join(', ');
}

/** Picks the courier furthest below its share among the rule's active bookings since it last changed. */
async function fromSplit(rule: CourierRule, live: SplitShare[]): Promise<Courier> {
  if (live.length === 1) return live[0]!.courier;
  const counts = await db.shipment.groupBy({
    by: ['courier'],
    where: { ruleId: rule.id, active: true, createdAt: { gte: rule.updatedAt } },
    _count: { _all: true },
  });
  const done = new Map(counts.map((c) => [c.courier, c._count._all]));
  const shares = live.reduce((n, s) => n + s.share, 0);
  const sent = live.reduce((n, s) => n + (done.get(s.courier) ?? 0), 0);
  let best = live[0]!;
  let bestGap = -Infinity;
  for (const s of live) {
    const gap = (s.share / shares) * (sent + 1) - (done.get(s.courier) ?? 0);
    if (gap > bestGap + 1e-9) {
      best = s;
      bestGap = gap;
    }
  }
  return best.courier;
}

export async function routeOrder(o: RoutableOrder): Promise<Route> {
  const [cfg, rules, enabled] = await Promise.all([getCourierConfig(), db.courierRule.findMany({ where: { enabled: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }), enabledCouriers()]);
  if (!enabled.size) return { courier: null, ruleId: null, reason: 'No courier is connected and switched on' };
  const zone = routeZone(o, cfg);
  for (const rule of rules) {
    if (!ruleMatches(rule, o, zone)) continue;
    const split = parseSplit(rule.split);
    const live = split.filter((s) => enabled.has(s.courier));
    if (!live.length) continue; // every courier in this rule is off: try the next rule
    const courier = await fromSplit(rule, live);
    const off = split.filter((s) => !enabled.has(s.courier)).map((s) => COURIER_LABELS[s.courier]);
    const how = live.length > 1 ? ` · split ${splitLabel(live)}` : '';
    return { courier, ruleId: rule.id, reason: `Rule “${rule.name}”${how}${off.length ? ` · ${off.join(' and ')} switched off` : ''}` };
  }
  if (isCourier(cfg.fallback) && enabled.has(cfg.fallback)) return { courier: cfg.fallback, ruleId: null, reason: 'No rule matched · default courier' };
  if (enabled.size === 1) return { courier: [...enabled][0]!, ruleId: null, reason: 'The only courier switched on' };
  return { courier: null, ruleId: null, reason: 'No rule matches this order and there’s no default courier' };
}
