import 'server-only';
import { cookies } from 'next/headers';
import { getCurrentUser } from './auth';
import { db } from './db';
import { RECENT_ORDERS_COOKIE } from './orders';

/**
 * Loads an order only for someone entitled to see it: its account holder, the browser that
 * placed it (httpOnly cookie of opaque ids), or an admin. Sequential order numbers alone
 * never grant access, so they can't be enumerated to read other customers' details.
 */
export async function loadOrderFor(number: string) {
  if (!/^EL-\d{4,10}$/.test(number)) return null;
  const order = await db.order.findUnique({
    where: { number },
    include: { items: true, events: { orderBy: { createdAt: 'asc' } }, returns: { orderBy: { createdAt: 'desc' } } },
  });
  if (!order) return null;
  const user = await getCurrentUser();
  if (user && (user.role === 'admin' || order.userId === user.id)) return order;
  const recent = ((await cookies()).get(RECENT_ORDERS_COOKIE)?.value ?? '').split('.');
  return recent.includes(order.id) ? order : null;
}

export function maskEmail(email: string) {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}${'•'.repeat(Math.max(3, Math.min(6, local.length - 1)))}@${domain}`;
}
