import 'server-only';
import { CourierError, call, cookieHeader, errorText, need, num, pick, storeCookies, str, type Ctx, type Jar } from './core';
import { matchPlace } from './places';
import type { CourierClient, StoreOption } from './types';

// CarryBee merchant API v2. Every call carries Client-ID, Client-Secret and Client-Context. Bookings
// need CarryBee's city and zone ids, which its address lookup reads from the written address; the
// city list is the fallback when the lookup can't place it.

const BASE = { live: 'https://developers.carrybee.com', sandbox: 'https://sandbox.carrybee.com' };
const PANEL = 'https://merchant.carrybee.com';
const PANEL_API = 'https://api-merchant.carrybee.com/api/v2';
const MONTH = 30 * 24 * 3600 * 1000;

function headers(ctx: Ctx) {
  need(ctx, [
    ['clientId', 'client ID'],
    ['clientSecret', 'client secret'],
    ['clientContext', 'client context'],
  ]);
  return { 'Client-ID': ctx.secrets.clientId!.trim(), 'Client-Secret': ctx.secrets.clientSecret!.trim(), 'Client-Context': ctx.secrets.clientContext!.trim() };
}

async function api(ctx: Ctx, path: string, json?: unknown) {
  const r = await call(`${ctx.sandbox ? BASE.sandbox : BASE.live}${path}`, { headers: headers(ctx), json });
  if (r.status === 401 || r.status === 403) throw new CourierError('CarryBee refused the client ID, secret or context. Copy them again from the CarryBee panel.', 'auth');
  if (r.status === 429) throw new CourierError('CarryBee is rate limiting requests (60 a minute). Try again shortly.', 'server');
  return r;
}

function failed(r: { status: number; data: unknown }) {
  return r.status >= 300 || pick(r.data, 'error') === true;
}

type Place = { id: number; name: string };

async function cityList(ctx: Ctx): Promise<Place[]> {
  const c = ctx.session.cities as { at: number; list: Place[] } | undefined;
  if (c && Date.now() - c.at < MONTH) return c.list;
  const r = await api(ctx, '/api/v2/cities');
  const raw = pick(r.data, 'data.cities', 'data');
  const out = (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).map((x) => ({ id: Number(x.id), name: str(x.name) })).filter((x) => x.id && x.name);
  if (out.length) ctx.session.cities = { at: Date.now(), list: out };
  return out;
}

async function zoneList(ctx: Ctx, cityId: number): Promise<Place[]> {
  const all = (ctx.session.zones ?? {}) as Record<string, { at: number; list: Place[] }>;
  if (all[cityId] && Date.now() - all[cityId].at < MONTH) return all[cityId].list;
  const r = await api(ctx, `/api/v2/zones/${cityId}`);
  const raw = pick(r.data, 'data.zones', 'data');
  const out = (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []).map((x) => ({ id: Number(x.id), name: str(x.name) })).filter((x) => x.id && x.name);
  if (out.length) ctx.session.zones = { ...all, [cityId]: { at: Date.now(), list: out } };
  return out;
}

async function locate(ctx: Ctx, address: string, district: string, area: string): Promise<{ city: number; zone: number }> {
  const r = await api(ctx, '/api/v2/address-details', { query: address, address });
  const city = num(pick(r.data, 'data.city_id', 'data.city.id'));
  const zone = num(pick(r.data, 'data.zone_id', 'data.zone.id'));
  if (!failed(r) && city && zone) return { city, zone };
  const c = matchPlace(district, await cityList(ctx), (x) => x.name);
  const z = c ? matchPlace(area, await zoneList(ctx, c.id), (x) => x.name) : null;
  if (c && z) return { city: c.id, zone: z.id };
  throw new CourierError(`CarryBee couldn’t place “${area}, ${district}” in its delivery areas. Check the address, or send this order with another courier.`, 'input');
}

// ---- merchant panel, for the fraud check only (NextAuth sign-in)

async function panelSession(ctx: Ctx, fresh = false): Promise<{ token: string; business: string }> {
  const saved = ctx.session.panel as { token: string; business: string; at: number } | undefined;
  if (!fresh && saved?.token && Date.now() - saved.at < 6 * 3600 * 1000) return saved;
  const phone = ctx.secrets.panelPhone?.replace(/\D/g, '').slice(-10);
  const password = ctx.secrets.panelPassword ?? '';
  if (!phone || phone.length !== 10 || !password) throw new CourierError('Add your merchant.carrybee.com login in Couriers to check CarryBee history.', 'setup');
  const jar: Jar = {};
  const csrf = await call(`${PANEL}/api/auth/csrf`);
  storeCookies(jar, csrf.headers);
  const csrfToken = str(pick(csrf.data, 'csrfToken'));
  if (!csrfToken) throw new CourierError('CarryBee’s sign-in changed, so its history can’t be checked.', 'server');
  const login = await call(`${PANEL}/api/auth/callback/login`, {
    method: 'POST',
    form: { phone: `+880${phone}`, password, csrfToken, json: 'true', callbackUrl: `${PANEL}/` },
    headers: { Cookie: cookieHeader(jar) },
    redirect: 'manual',
  });
  storeCookies(jar, login.headers);
  const s = await call(`${PANEL}/api/auth/session`, { headers: { Cookie: cookieHeader(jar) } });
  const token = str(pick(s.data, 'accessToken', 'user.accessToken'));
  const business = str(pick(s.data, 'user.selectedBusinessId', 'selectedBusinessId'));
  if (!token || !business) throw new CourierError('CarryBee didn’t accept the panel mobile or password.', 'auth');
  ctx.session.panel = { token, business, at: Date.now() };
  return { token, business };
}

export const carrybee: CourierClient = {
  async test(ctx) {
    const r = await api(ctx, '/api/v2/stores');
    if (failed(r)) throw new CourierError(errorText(r.data, `CarryBee answered ${r.status}.`), 'server');
    const raw = pick(r.data, 'data.stores', 'data');
    const stores: StoreOption[] = (Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [])
      .filter((s) => s.is_active !== false && s.is_approved !== false)
      .map((s) => ({ id: str(s.id), name: str(s.name) || `Store ${str(s.id)}`, isDefault: s.is_default_pickup_store === true }));
    return { message: stores.length ? `Connected · ${stores.length} pickup ${stores.length === 1 ? 'store' : 'stores'}` : 'Connected · add an approved pickup store in the CarryBee panel', stores };
  },

  async book(ctx, o) {
    if (!ctx.storeId) throw new CourierError('Choose a CarryBee pickup store in Couriers first.', 'setup');
    const place = await locate(ctx, o.address, o.district, o.area);
    const r = await api(ctx, '/api/v2/orders', {
      store_id: ctx.storeId,
      merchant_order_id: o.invoice,
      delivery_type: o.express ? 2 : 1,
      product_type: 1, // parcel
      recipient_phone: o.phone,
      recipient_name: o.name.slice(0, 100),
      recipient_address: o.address.slice(0, 250),
      city_id: place.city,
      zone_id: place.zone,
      recipient_city: place.city,
      recipient_zone: place.zone,
      special_instruction: o.note.slice(0, 250),
      item_weight: Math.min(25000, Math.max(1, Math.round(o.grams))),
      item_quantity: o.quantity,
      collectable_amount: o.cod,
      item_description: o.description.slice(0, 250),
    });
    const id = str(pick(r.data, 'data.order.consignment_id', 'data.consignment_id'));
    if (failed(r) || !id) throw new CourierError(errorText(r.data, `CarryBee couldn’t book this parcel (${r.status}).`), r.status === 422 ? 'input' : 'server');
    return { consignmentId: id, trackingCode: id, status: str(pick(r.data, 'data.order.transfer_status', 'data.order.status')) || 'created', fee: num(pick(r.data, 'data.order.delivery_fee')) };
  },

  async status(ctx, ref) {
    const r = await api(ctx, `/api/v2/orders/${encodeURIComponent(ref.consignmentId)}/details`);
    const raw = str(pick(r.data, 'data.transfer_status', 'data.order.transfer_status', 'data.status', 'data.order_status'));
    if (failed(r) || !raw) throw new CourierError(errorText(r.data, 'CarryBee has no status for this parcel yet.'), 'server');
    return { raw, collected: num(pick(r.data, 'data.collected_amount', 'data.order.collected_amount')), fee: num(pick(r.data, 'data.delivery_fee', 'data.order.delivery_fee')) };
  },

  async cancel(ctx, ref, reason) {
    const r = await api(ctx, `/api/v2/orders/${encodeURIComponent(ref.consignmentId)}/cancel`, { cancellation_reason: reason.slice(0, 200) || 'Cancelled by the merchant' });
    if (failed(r)) throw new CourierError(errorText(r.data, 'CarryBee couldn’t cancel this booking. It may already be picked up.'), 'input');
  },

  canCheckFraud(ctx) {
    return Boolean(ctx.secrets.panelPhone && ctx.secrets.panelPassword);
  },

  async fraud(ctx, phone) {
    const ask = async (fresh: boolean) => {
      const s = await panelSession(ctx, fresh);
      return call(`${PANEL_API}/businesses/${encodeURIComponent(s.business)}/fraud-check/${phone}`, { headers: { Authorization: `Bearer ${s.token}` } });
    };
    let r = await ask(false);
    if (r.status === 401 || r.status === 403) r = await ask(true);
    const total = num(pick(r.data, 'data.total_order'));
    if (r.status !== 200 || total == null) throw new CourierError(errorText(r.data, 'CarryBee didn’t return a history for this number.'), 'server');
    const cancelled = num(pick(r.data, 'data.cancelled_order')) ?? 0;
    return { total, delivered: Math.max(0, total - cancelled), cancelled, detail: { successRate: num(pick(r.data, 'data.success_rate')) } };
  },
};
