import 'server-only';
import { Prisma } from '@prisma/client';

// Customer segments from recency, frequency and spend (RFM). Computed in SQL from orders so
// they are always current, and so lists can be filtered and paged in the database.

export const SEGMENTS = [
  { id: 'champion', label: 'Champions', rule: '3+ orders, ordered in the last 60 days, ৳25,000+ spent', action: 'Early access to new drops and a personal thank-you.' },
  { id: 'loyal', label: 'Loyal', rule: '3+ orders, ordered in the last 4 months', action: 'Keep them close: previews, alterations, first pick of restocks.' },
  { id: 'promising', label: 'Promising', rule: '2+ orders, ordered in the last 3 months', action: 'Suggest pieces that complete what they bought.' },
  { id: 'new', label: 'New', rule: 'First order in the last 30 days', action: 'Welcome call or WhatsApp: check the fit, offer an exchange.' },
  { id: 'at_risk', label: 'At risk', rule: 'Repeat customers quiet for 3–8 months', action: 'Win-back message with something new in their size.' },
  { id: 'one_time', label: 'One-time', rule: 'One order, 1–4 months ago', action: 'Second-order nudge with a free-delivery code.' },
  { id: 'lapsed', label: 'Lapsed', rule: 'No order for 8+ months, or one order 4+ months ago', action: 'Seasonal campaign only. Don’t over-message.' },
  { id: 'lead', label: 'Leads', rule: 'Subscribed or registered, no order yet', action: 'Welcome series; first-order offer.' },
] as const;
export type SegmentId = (typeof SEGMENTS)[number]['id'];
export const SEGMENT_LABEL = Object.fromEntries(SEGMENTS.map((s) => [s.id, s.label])) as Record<SegmentId, string>;
export const isSegment = (v: string | undefined): v is SegmentId => SEGMENTS.some((s) => s.id === v);

export const ACTIVITY_KINDS = ['note', 'call', 'whatsapp', 'sms', 'email', 'visit'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  note: 'Note',
  call: 'Phone call',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  email: 'Email',
  visit: 'Studio visit',
};

export const CHAMPION_SPEND = 2_500_000; // ৳25,000 in poisha

/** Per-contact order stats and segment, as a SQL subquery: id, orders, spend, first_order, last_order, segment. */
export function contactStatsSql(now = new Date()) {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  return Prisma.sql`
    SELECT s.*,
      CASE
        WHEN s.orders = 0 THEN 'lead'
        WHEN s.orders >= 3 AND s.last_order >= ${ago(60)} AND s.spend >= ${CHAMPION_SPEND} THEN 'champion'
        WHEN s.orders >= 3 AND s.last_order >= ${ago(120)} THEN 'loyal'
        WHEN s.orders = 1 AND s.last_order >= ${ago(30)} THEN 'new'
        WHEN s.orders >= 2 AND s.last_order >= ${ago(90)} THEN 'promising'
        WHEN s.orders >= 2 AND s.last_order >= ${ago(240)} THEN 'at_risk'
        WHEN s.orders = 1 AND s.last_order >= ${ago(120)} THEN 'one_time'
        ELSE 'lapsed'
      END AS segment
    FROM (
      SELECT c."id",
             COUNT(o."id") FILTER (WHERE o."status" <> 'cancelled')::int AS orders,
             COALESCE(SUM(o."total" - o."refundedTotal") FILTER (WHERE o."status" <> 'cancelled'), 0)::float8 AS spend,
             MIN(o."createdAt") FILTER (WHERE o."status" <> 'cancelled') AS first_order,
             MAX(o."createdAt") FILTER (WHERE o."status" <> 'cancelled') AS last_order
      FROM "Contact" c LEFT JOIN "Order" o ON o."contactId" = c."id"
      GROUP BY c."id"
    ) s`;
}

/** Tags are stored lower-case and comma separated. */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(',')
        .map((t) =>
          t
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9 -]/g, '')
            .replace(/\s+/g, '-')
            .slice(0, 24),
        )
        .filter(Boolean),
    ),
  ].slice(0, 12);
}

export const tagList = (stored: string) => (stored ? stored.split(',').filter(Boolean) : []);
