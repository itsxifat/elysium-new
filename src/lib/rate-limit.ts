import 'server-only';
import { headers } from 'next/headers';
import { db } from './db';

/**
 * The visitor's IP. Behind Cloudflare or Vercel the platform sets these headers; the
 * right-most X-Forwarded-For entry is the one added by the closest proxy, so it's the
 * hardest for a client to spoof.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const cf = h.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const real = h.get('x-real-ip');
  if (real) return real.trim();
  const xff = h.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1]!;
  }
  return 'unknown';
}

export type RateResult = { ok: boolean; retryAfter: number };

/**
 * Fixed-window limiter stored in Postgres, so it holds across every server instance.
 * Use for sensitive, low-volume actions: sign-in, registration, checkout, reviews.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number, id?: string): Promise<RateResult> {
  const key = `${bucket}:${id ?? (await clientIp())}`.slice(0, 200);
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  try {
    const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."resetAt" < ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" < ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
      RETURNING "count", "resetAt"`;
    const row = rows[0];
    if (!row) return { ok: true, retryAfter: 0 };
    const retryAfter = Math.max(0, Math.ceil((new Date(row.resetAt).getTime() - now.getTime()) / 1000));
    return { ok: Number(row.count) <= limit, retryAfter };
  } catch (err) {
    // Fail open so a limiter problem never takes the shop down, but log it.
    console.error('rate limit error', err);
    return { ok: true, retryAfter: 0 };
  }
}

// In-memory limiter for high-volume, read-only endpoints (search). Per instance.
const memory = new Map<string, { count: number; resetAt: number }>();
export function memoryRateLimit(key: string, limit: number, windowSeconds: number): RateResult {
  const now = Date.now();
  if (memory.size > 50_000) {
    for (const [k, v] of memory) if (v.resetAt < now) memory.delete(k);
  }
  const entry = memory.get(key);
  if (!entry || entry.resetAt < now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
}

export function tooManyMessage(retryAfter: number) {
  const mins = Math.ceil(retryAfter / 60);
  return `Too many attempts. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`;
}
