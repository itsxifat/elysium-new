import { Prisma } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth';
import { formatBdMobile } from '@/lib/bd';
import { SEGMENT_LABEL, contactStatsSql, isSegment, type SegmentId } from '@/lib/crm';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Neutralises spreadsheet formula injection and quotes every cell. */
function cell(v: string | number | null | undefined) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Campaign lists. Only contacts who opted in to the chosen channel are included, so a list
 * exported here can be used for marketing without breaching consent.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('Not found', { status: 404 });

  const url = new URL(request.url);
  const channel = url.searchParams.get('channel') === 'sms' ? 'sms' : 'email';
  const segment = url.searchParams.get('segment') ?? undefined;
  const tag = (url.searchParams.get('tag') ?? '').toLowerCase().slice(0, 24);
  const conditions = [
    channel === 'sms' ? Prisma.sql`c."smsOptIn" = true AND c."phone" <> ''` : Prisma.sql`c."emailOptIn" = true`,
    isSegment(segment) ? Prisma.sql`s.segment = ${segment}` : null,
    tag ? Prisma.sql`(',' || c."tags" || ',') LIKE ${`%,${tag},%`}` : null,
  ].filter((x): x is Prisma.Sql => x != null);

  const rows = await db.$queryRaw<
    { name: string; email: string; phone: string; district: string; tags: string; orders: number; spend: number; last_order: Date | null; segment: SegmentId }[]
  >`
    SELECT c."name", c."email", c."phone", c."district", c."tags", s.orders, s.spend, s.last_order, s.segment
    FROM "Contact" c JOIN (${contactStatsSql()}) s ON s."id" = c."id"
    WHERE ${Prisma.join(conditions, ' AND ')}
    ORDER BY s.spend DESC LIMIT 50000`;

  const head = channel === 'sms' ? ['Name', 'Mobile', 'District', 'Segment', 'Orders', 'Spend (BDT)', 'Last order', 'Tags'] : ['Name', 'Email', 'District', 'Segment', 'Orders', 'Spend (BDT)', 'Last order', 'Tags'];
  const lines = [head.map(cell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        channel === 'sms' ? formatBdMobile(r.phone) : r.email,
        r.district,
        SEGMENT_LABEL[r.segment],
        r.orders,
        (r.spend / 100).toFixed(0),
        r.last_order ? new Date(r.last_order.getTime() + 6 * 3_600_000).toISOString().slice(0, 10) : '',
        r.tags.split(',').join(' '),
      ]
        .map(cell)
        .join(','),
    );
  }
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="elysium-${channel}-list-${stamp}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
