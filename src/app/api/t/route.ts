import { after } from 'next/server';
import { flush, record } from '@/lib/analytics-buffer';
import { getCatalog } from '@/lib/catalog';
import { clientIp } from '@/lib/rate-limit';
import { isSameOrigin } from '@/lib/security';
import { DEVICES, SOURCES, type TrackEvent } from '@/lib/track';

// Analytics beacon. Accepts tiny same-origin JSON bodies, drops bots, and only increments
// in-memory counters (see analytics-buffer.ts). Always answers 204 so it can't be used to probe.

const EVENTS: TrackEvent[] = ['pv', 'product', 'bag', 'checkout'];
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|monitor|curl|wget|python|axios/i;

// A light per-instance limiter: plenty for a real visitor, useless for inflating numbers.
// Bounded, so a flood from many addresses can't grow memory or make each request scan the map.
const hits = new Map<string, { n: number; reset: number }>();
const MAX_IPS = 20_000;
let lastSweep = 0;
function allowed(ip: string): boolean {
  const now = Date.now();
  if (hits.size >= MAX_IPS && now - lastSweep > 1_000) {
    lastSweep = now;
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    if (!h && hits.size >= MAX_IPS) return false; // under a flood: count nothing new
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return true;
  }
  h.n++;
  return h.n <= 90;
}

const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  if (!(site === 'same-origin' || isSameOrigin(request))) return done();
  if (BOT.test(request.headers.get('user-agent') ?? '')) return done();
  if (Number(request.headers.get('content-length') ?? 0) > 512) return done();
  if (!allowed(await clientIp())) return done();

  let body: { e?: unknown; s?: unknown; d?: unknown; n?: unknown; p?: unknown };
  try {
    const text = await request.text();
    if (text.length > 512) return done();
    body = JSON.parse(text);
  } catch {
    return done();
  }
  const event = EVENTS.find((x) => x === body.e);
  const source = SOURCES.find((x) => x === body.s);
  const device = DEVICES.find((x) => x === body.d);
  if (!event || !source || !device) return done();

  let productId: string | undefined;
  if ((event === 'product' || event === 'bag') && typeof body.p === 'string' && /^[a-z0-9]{20,40}$/.test(body.p)) {
    const catalog = await getCatalog();
    if (catalog.some((p) => p.id === body.p)) productId = body.p;
  }
  record({ event, source, device, newSession: body.n === true, productId });
  after(() => flush());
  return done();
}
