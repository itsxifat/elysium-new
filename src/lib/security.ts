import 'server-only';

/**
 * Route handlers don't get the automatic Origin check that Server Actions have, so every
 * state-changing handler calls this (CSRF protection on top of SameSite=Lax cookies).
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' } as const;
