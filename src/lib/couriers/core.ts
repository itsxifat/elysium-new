import 'server-only';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { seal, unseal } from '@/lib/secrets';
import { COURIER_LABELS, type Courier } from '@/lib/courier-meta';

// Shared plumbing for the courier clients: HTTP with timeouts, readable errors, cookie jars for the
// merchant panels, and loading or saving an account's encrypted keys and cached session.

export type CourierErrorKind = 'auth' | 'input' | 'network' | 'server' | 'setup';

export class CourierError extends Error {
  constructor(
    message: string,
    public kind: CourierErrorKind = 'server',
  ) {
    super(message);
  }
}

export type Secrets = Record<string, string>;
export type Session = Record<string, unknown>;

export type Ctx = {
  provider: Courier;
  sandbox: boolean;
  secrets: Secrets;
  /** Mutable: clients cache tokens here and the change is saved after the call. */
  session: Session;
  storeId: string;
};

export type Reply = { status: number; data: unknown; text: string; headers: Headers };

type CallOptions = {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  json?: unknown;
  form?: Record<string, string>;
  timeoutMs?: number;
  redirect?: RequestRedirect;
};

/** fetch with a timeout; parses JSON when the body is JSON. Never throws on HTTP status. */
export async function call(url: string, o: CallOptions = {}): Promise<Reply> {
  const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'ElysiumStore/1.0', ...o.headers };
  let body: string | undefined;
  if (o.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(o.json);
  } else if (o.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(o.form).toString();
  }
  let res: Response;
  try {
    res = await fetch(url, {
      method: o.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      redirect: o.redirect ?? 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(o.timeoutMs ?? 15_000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    throw new CourierError(timedOut ? 'The courier took too long to answer. Try again in a minute.' : 'Couldn’t reach the courier. Check the server’s internet connection.', 'network');
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { status: res.status, data, text, headers: res.headers };
}

/** Pulls a human message out of the many error shapes couriers use. */
export function errorText(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback;
  const d = data as Record<string, unknown>;
  const errors = d.errors ?? d.error_messages ?? (typeof d.error === 'object' ? d.error : null);
  if (errors && typeof errors === 'object') {
    const first = Object.values(errors as Record<string, unknown>).flat()[0];
    if (typeof first === 'string' && first) return first;
  }
  for (const k of ['message', 'msg', 'error_message', 'error']) {
    const v = d[k];
    if (typeof v === 'string' && v && v !== 'true' && v !== 'false') return v;
  }
  return fallback;
}

export function str(v: unknown): string {
  return v == null ? '' : String(v);
}

export function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Reads a nested value by trying several paths: pick(d, 'data.order.consignment_id', 'consignment_id'). */
export function pick(data: unknown, ...paths: string[]): unknown {
  for (const p of paths) {
    let cur: unknown = data;
    for (const k of p.split('.')) {
      if (cur && typeof cur === 'object' && k in (cur as object)) cur = (cur as Record<string, unknown>)[k];
      else {
        cur = undefined;
        break;
      }
    }
    if (cur !== undefined && cur !== null && cur !== '') return cur;
  }
  return undefined;
}

/** "+8801712345678" → "01712345678", the spelling every courier expects. */
export function localMobile(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? `0${digits.slice(-10)}` : digits;
}

// ---------------------------------------------------------------- cookie jar (merchant panels)

export type Jar = Record<string, string>;

export function storeCookies(jar: Jar, headers: Headers) {
  for (const line of headers.getSetCookie()) {
    const [pair] = line.split(';');
    const eq = pair!.indexOf('=');
    if (eq > 0) jar[pair!.slice(0, eq).trim()] = pair!.slice(eq + 1).trim();
  }
}

export function cookieHeader(jar: Jar): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

// ---------------------------------------------------------------- accounts

export function newWebhookKey() {
  return randomBytes(24).toString('base64url');
}

export async function getAccountRow(provider: Courier) {
  return db.courierAccount.upsert({ where: { provider }, create: { provider, webhookKey: newWebhookKey() }, update: {} });
}

/**
 * Runs fn with the account's decrypted keys, then saves any session change (a refreshed token, a
 * panel cookie) back, encrypted. Throws a setup error when the account has no keys yet.
 */
export async function withAccount<T>(provider: Courier, fn: (ctx: Ctx) => Promise<T>): Promise<T> {
  const row = await getAccountRow(provider);
  const secrets = await unseal<Secrets>(row.secrets, {});
  if (!Object.values(secrets).some(Boolean)) throw new CourierError(`${COURIER_LABELS[provider]} isn’t connected yet. Add its keys in Couriers.`, 'setup');
  const session = await unseal<Session>(row.session, {});
  const before = JSON.stringify(session);
  const ctx: Ctx = { provider, sandbox: row.sandbox, secrets, session, storeId: row.storeId };
  try {
    return await fn(ctx);
  } finally {
    const after = JSON.stringify(ctx.session);
    if (after !== before) await db.courierAccount.update({ where: { provider }, data: { session: await seal(ctx.session) } });
  }
}

/** Throws a setup error naming the first missing key. */
export function need(ctx: Ctx, keys: [string, string][]) {
  for (const [k, label] of keys) {
    if (!ctx.secrets[k]?.trim()) throw new CourierError(`${COURIER_LABELS[ctx.provider]}: add the ${label} in Couriers first.`, 'setup');
  }
}
