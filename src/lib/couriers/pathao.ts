import 'server-only';
import { CourierError, call, errorText, need, num, pick, str, type Ctx } from './core';
import { matchPlace } from './places';
import type { CourierClient, StoreOption } from './types';

// Pathao Courier merchant API ("aladdin"). OAuth password grant with the merchant login; the token
// lasts five days and is refreshed with its refresh token. City and zone ids come from Pathao's own
// lists, matched by name and cached for a month.

const BASE = { live: 'https://api-hermes.pathao.com', sandbox: 'https://courier-api-sandbox.pathao.com' };
const PANEL = 'https://merchant.pathao.com/api/v1';
const MONTH = 30 * 24 * 3600 * 1000;

type Token = { access: string; refresh: string; expires: number };
type Place = { id: number; name: string };

function base(ctx: Ctx) {
  return ctx.sandbox ? BASE.sandbox : BASE.live;
}

async function issue(ctx: Ctx, grant: 'password' | 'refresh_token'): Promise<Token> {
  need(ctx, [
    ['clientId', 'client ID'],
    ['clientSecret', 'client secret'],
    ['username', 'merchant login email'],
    ['password', 'merchant login password'],
  ]);
  const prev = ctx.session.token as Token | undefined;
  const r = await call(`${base(ctx)}/aladdin/api/v1/issue-token`, {
    json:
      grant === 'refresh_token' && prev
        ? { client_id: ctx.secrets.clientId!.trim(), client_secret: ctx.secrets.clientSecret!.trim(), grant_type: 'refresh_token', refresh_token: prev.refresh }
        : {
            client_id: ctx.secrets.clientId!.trim(),
            client_secret: ctx.secrets.clientSecret!.trim(),
            grant_type: 'password',
            username: ctx.secrets.username!.trim(),
            password: ctx.secrets.password,
          },
  });
  const access = str(pick(r.data, 'access_token'));
  if (r.status !== 200 || !access) {
    if (grant === 'refresh_token') return issue(ctx, 'password');
    throw new CourierError(errorText(r.data, 'Pathao didn’t accept the client ID, secret or merchant login.'), r.status >= 500 ? 'server' : 'auth');
  }
  const token = { access, refresh: str(pick(r.data, 'refresh_token')), expires: Date.now() + (num(pick(r.data, 'expires_in')) ?? 432000) * 1000 - 3600_000 };
  ctx.session.token = token;
  return token;
}

async function token(ctx: Ctx): Promise<string> {
  const t = ctx.session.token as Token | undefined;
  if (t?.access && t.expires > Date.now()) return t.access;
  return (await issue(ctx, t?.refresh ? 'refresh_token' : 'password')).access;
}

async function api(ctx: Ctx, path: string, json?: unknown, retry = true) {
  const r = await call(`${base(ctx)}${path}`, { headers: { Authorization: `Bearer ${await token(ctx)}` }, json });
  if (r.status === 401 && retry) {
    delete ctx.session.token;
    return api(ctx, path, json, false);
  }
  if (r.status === 401) throw new CourierError('Pathao refused the saved login. Check the client ID, secret and merchant login.', 'auth');
  return r;
}

function list(data: unknown): Record<string, unknown>[] {
  const d = pick(data, 'data.data', 'data');
  return Array.isArray(d) ? (d as Record<string, unknown>[]) : [];
}

async function cities(ctx: Ctx): Promise<Place[]> {
  const c = ctx.session.cities as { at: number; list: Place[] } | undefined;
  if (c && Date.now() - c.at < MONTH) return c.list;
  const r = await api(ctx, '/aladdin/api/v1/city-list');
  const out = list(r.data).map((x) => ({ id: Number(x.city_id), name: str(x.city_name) })).filter((x) => x.id && x.name);
  if (out.length) ctx.session.cities = { at: Date.now(), list: out };
  return out;
}

async function zones(ctx: Ctx, cityId: number): Promise<Place[]> {
  const all = (ctx.session.zones ?? {}) as Record<string, { at: number; list: Place[] }>;
  const z = all[cityId];
  if (z && Date.now() - z.at < MONTH) return z.list;
  const r = await api(ctx, `/aladdin/api/v1/cities/${cityId}/zone-list`);
  const out = list(r.data).map((x) => ({ id: Number(x.zone_id), name: str(x.zone_name) })).filter((x) => x.id && x.name);
  if (out.length) ctx.session.zones = { ...all, [cityId]: { at: Date.now(), list: out } };
  return out;
}

async function panelToken(ctx: Ctx, fresh = false): Promise<string> {
  const saved = ctx.session.panel as { token: string; at: number } | undefined;
  if (!fresh && saved?.token && Date.now() - saved.at < 12 * 3600 * 1000) return saved.token;
  need(ctx, [
    ['username', 'merchant login email'],
    ['password', 'merchant login password'],
  ]);
  const r = await call(`${PANEL}/login`, { json: { username: ctx.secrets.username!.trim(), password: ctx.secrets.password } });
  const t = str(pick(r.data, 'access_token', 'data.access_token'));
  if (!t) throw new CourierError('Pathao’s merchant panel didn’t accept the login, so its history can’t be checked.', 'auth');
  ctx.session.panel = { token: t, at: Date.now() };
  return t;
}

export const pathao: CourierClient = {
  async test(ctx) {
    delete ctx.session.token;
    await token(ctx);
    const r = await api(ctx, '/aladdin/api/v1/stores');
    const stores: StoreOption[] = list(r.data)
      .filter((s) => s.is_active !== 0 && s.is_active !== false)
      .map((s) => ({ id: str(s.store_id), name: str(s.store_name) || `Store ${str(s.store_id)}`, isDefault: s.is_default_store === 1 || s.is_default_store === true }));
    return { message: stores.length ? `Connected · ${stores.length} pickup ${stores.length === 1 ? 'store' : 'stores'}` : 'Connected · add a pickup store in the Pathao panel', stores };
  },

  async book(ctx, o) {
    if (!ctx.storeId) throw new CourierError('Choose a Pathao pickup store in Couriers first.', 'setup');
    // City and zone help Pathao sort the parcel; when either can't be matched, Pathao reads the address.
    let place: { recipient_city?: number; recipient_zone?: number } = {};
    try {
      const city = matchPlace(o.district, await cities(ctx), (c) => c.name);
      const zone = city ? matchPlace(o.area, await zones(ctx, city.id), (z) => z.name) : null;
      if (city && zone) place = { recipient_city: city.id, recipient_zone: zone.id };
    } catch (e) {
      if (e instanceof CourierError && e.kind === 'auth') throw e;
    }
    const r = await api(ctx, '/aladdin/api/v1/orders', {
      store_id: Number(ctx.storeId),
      merchant_order_id: o.invoice,
      recipient_name: o.name.slice(0, 100).padEnd(3, '.'),
      recipient_phone: o.phone,
      recipient_address: o.address.slice(0, 220).padEnd(10, '.'),
      ...place,
      delivery_type: 48, // normal delivery
      item_type: 2, // parcel
      special_instruction: o.note.slice(0, 250),
      item_quantity: o.quantity,
      item_weight: Math.min(10, Math.max(0.5, Math.round(o.grams / 100) / 10)),
      item_description: o.description.slice(0, 250),
      amount_to_collect: o.cod,
    });
    const id = str(pick(r.data, 'data.consignment_id'));
    if (r.status !== 200 || !id) throw new CourierError(errorText(r.data, `Pathao couldn’t book this parcel (${r.status}).`), r.status === 422 ? 'input' : 'server');
    return { consignmentId: id, trackingCode: id, status: str(pick(r.data, 'data.order_status')) || 'Pending', fee: num(pick(r.data, 'data.delivery_fee')) };
  },

  async status(ctx, ref) {
    const r = await api(ctx, `/aladdin/api/v1/orders/${encodeURIComponent(ref.consignmentId)}/info`);
    const raw = str(pick(r.data, 'data.order_status_slug', 'data.order_status'));
    if (r.status !== 200 || !raw) throw new CourierError(errorText(r.data, 'Pathao has no status for this parcel yet.'), 'server');
    return { raw, collected: num(pick(r.data, 'data.collected_amount')), fee: num(pick(r.data, 'data.delivery_fee')) };
  },

  canCheckFraud(ctx) {
    return Boolean(ctx.secrets.username && ctx.secrets.password);
  },

  async fraud(ctx, phone) {
    const ask = async (fresh: boolean) =>
      call(`${PANEL}/user/success`, { json: { phone }, headers: { Authorization: `Bearer ${await panelToken(ctx, fresh)}` } });
    let r = await ask(false);
    if (r.status === 401) r = await ask(true);
    const c = pick(r.data, 'data.customer') as Record<string, unknown> | undefined;
    if (r.status !== 200 || !c) throw new CourierError(errorText(r.data, 'Pathao didn’t return a history for this number.'), 'server');
    const total = num(c.total_delivery) ?? 0;
    const delivered = num(c.successful_delivery) ?? 0;
    return { total, delivered, cancelled: Math.max(0, total - delivered) };
  },
};
