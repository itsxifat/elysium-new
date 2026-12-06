import 'server-only';
import { CourierError, call, cookieHeader, errorText, need, num, pick, storeCookies, str, type Ctx, type Jar } from './core';
import type { CourierClient } from './types';

// Steadfast Courier (packzy). API: https://portal.packzy.com/api/v1, Api-Key and Secret-Key headers.
// Bookings are refused for a duplicate invoice, so a retried booking never makes two parcels.

const API = 'https://portal.packzy.com/api/v1';
const PANEL = 'https://steadfast.com.bd';

function headers(ctx: Ctx) {
  need(ctx, [
    ['apiKey', 'API key'],
    ['secretKey', 'secret key'],
  ]);
  return { 'Api-Key': ctx.secrets.apiKey!.trim(), 'Secret-Key': ctx.secrets.secretKey!.trim() };
}

async function api(ctx: Ctx, path: string, json?: unknown) {
  const r = await call(`${API}${path}`, { headers: headers(ctx), json });
  if (r.status === 401 || r.status === 403) throw new CourierError('Steadfast refused the API key or secret key. Copy them again from Steadfast → API.', 'auth');
  if (r.status === 429) throw new CourierError('Steadfast is rate limiting requests. Try again in a minute.', 'server');
  return r;
}

// ---- merchant panel, for the fraud check only

async function panelLogin(ctx: Ctx): Promise<Jar> {
  const email = ctx.secrets.panelEmail?.trim();
  const password = ctx.secrets.panelPassword ?? '';
  if (!email || !password) throw new CourierError('Add your steadfast.com.bd login in Couriers to check Steadfast history.', 'setup');
  const jar: Jar = {};
  const page = await call(`${PANEL}/login`, { headers: { Accept: 'text/html' } });
  storeCookies(jar, page.headers);
  const token = /name="_token"\s+value="([^"]+)"/.exec(page.text)?.[1];
  if (!token) throw new CourierError('Steadfast’s login page changed, so the history check can’t sign in.', 'server');
  const res = await call(`${PANEL}/login`, {
    method: 'POST',
    form: { _token: token, email, password },
    headers: { Accept: 'text/html', Cookie: cookieHeader(jar) },
    redirect: 'manual',
  });
  storeCookies(jar, res.headers);
  const to = res.headers.get('location') ?? '';
  if (res.status >= 400 || /\/login\b/.test(to)) throw new CourierError('Steadfast didn’t accept the panel email or password.', 'auth');
  ctx.session.panel = { jar, at: Date.now() };
  return jar;
}

async function panelCheck(ctx: Ctx, phone: string, retry = true): Promise<{ delivered: number; cancelled: number } | null> {
  const saved = ctx.session.panel as { jar?: Jar } | undefined;
  const jar = saved?.jar ?? (await panelLogin(ctx));
  const r = await call(`${PANEL}/user/frauds/check/${phone}`, { headers: { Cookie: cookieHeader(jar), 'X-Requested-With': 'XMLHttpRequest' }, redirect: 'manual' });
  if (r.status >= 300 && r.status < 400) {
    delete ctx.session.panel;
    return retry ? panelCheck(ctx, phone, false) : null;
  }
  if (r.status !== 200 || !r.data) return null;
  const delivered = num(pick(r.data, 'total_delivered', 'data.total_delivered'));
  const cancelled = num(pick(r.data, 'total_cancelled', 'data.total_cancelled'));
  if (delivered == null && cancelled == null) return null;
  return { delivered: delivered ?? 0, cancelled: cancelled ?? 0 };
}

export const steadfast: CourierClient = {
  async test(ctx) {
    const r = await api(ctx, '/get_balance');
    if (r.status !== 200) throw new CourierError(errorText(r.data, `Steadfast answered ${r.status}.`), 'server');
    const balance = num(pick(r.data, 'current_balance'));
    return { message: balance == null ? 'Connected' : `Connected · balance ৳${balance.toLocaleString('en-IN')}` };
  },

  async book(ctx, o) {
    const r = await api(ctx, '/create_order', {
      invoice: o.invoice,
      recipient_name: o.name.slice(0, 100),
      recipient_phone: o.phone,
      recipient_address: o.address.slice(0, 490),
      cod_amount: o.cod,
      note: o.note.slice(0, 480),
      item_description: o.description.slice(0, 480),
      total_lot: o.quantity,
      delivery_type: 0, // home delivery
    });
    const c = pick(r.data, 'consignment') as Record<string, unknown> | undefined;
    if (r.status !== 200 || !c || pick(r.data, 'status') !== 200) {
      throw new CourierError(errorText(r.data, `Steadfast couldn’t book this parcel (${r.status}).`), r.status === 422 || r.status === 400 ? 'input' : 'server');
    }
    return { consignmentId: str(c.consignment_id), trackingCode: str(c.tracking_code), status: str(c.status) || 'in_review', fee: null };
  },

  async status(ctx, ref) {
    const path = ref.consignmentId ? `/status_by_cid/${encodeURIComponent(ref.consignmentId)}` : `/status_by_invoice/${encodeURIComponent(ref.invoice)}`;
    const r = await api(ctx, path);
    const raw = str(pick(r.data, 'delivery_status'));
    if (r.status !== 200 || !raw) throw new CourierError(errorText(r.data, 'Steadfast has no status for this parcel yet.'), 'server');
    return { raw };
  },

  canCheckFraud(ctx) {
    return Boolean((ctx.secrets.apiKey && ctx.secrets.secretKey) || (ctx.secrets.panelEmail && ctx.secrets.panelPassword));
  },

  async fraud(ctx, phone) {
    // The API's score endpoint first; the merchant panel when it isn't available to this account.
    if (ctx.secrets.apiKey && ctx.secrets.secretKey) {
      const r = await api(ctx, `/fraud_check/score/${phone}`).catch(() => null);
      if (r && r.status === 200 && r.data) {
        const total = num(pick(r.data, 'total_parcels', 'data.total_parcels'));
        const delivered = num(pick(r.data, 'delivered_parcels', 'data.delivered_parcels'));
        const cancelled = num(pick(r.data, 'cancelled_parcels', 'data.cancelled_parcels'));
        if (total != null || delivered != null) {
          const reports = pick(r.data, 'merchant_reports', 'data.merchant_reports');
          return {
            total: total ?? (delivered ?? 0) + (cancelled ?? 0),
            delivered: delivered ?? 0,
            cancelled: cancelled ?? 0,
            detail: { riskLevel: str(pick(r.data, 'risk_level', 'data.risk_level')), reports: Array.isArray(reports) ? reports.length : 0 },
          };
        }
      }
    }
    const p = await panelCheck(ctx, phone);
    if (!p) throw new CourierError('Steadfast didn’t return a history for this number.', 'server');
    return { total: p.delivered + p.cancelled, delivered: p.delivered, cancelled: p.cancelled };
  },
};
