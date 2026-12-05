import type { Prisma } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Neutralises spreadsheet formula injection and quotes every cell. */
function cell(v: string | number | null | undefined) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('Not found', { status: 404 });

  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const since = url.searchParams.get('since');
  const where: Prisma.OrderWhereInput = {};
  if (status && ['unfulfilled', 'fulfilled', 'delivered', 'cancelled'].includes(status)) where.status = status;
  // Dates are Dhaka calendar days (UTC+6).
  if (since && /^\d{4}-\d{2}-\d{2}$/.test(since)) where.createdAt = { gte: new Date(`${since}T00:00:00+06:00`) };

  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 20_000,
    include: { items: { select: { quantity: true } } },
  });

  const head = [
    'Order',
    'Placed (Dhaka)',
    'Customer',
    'Email',
    'Mobile',
    'Status',
    'Payment type',
    'Payment status',
    'Paid with',
    'Items',
    'Subtotal (BDT)',
    'Discount (BDT)',
    'Delivery (BDT)',
    'VAT included (BDT)',
    'Total (BDT)',
    'Refunded (BDT)',
    'Code',
    'Delivery',
    'Zone',
    'Area',
    'District',
    'Source',
    'Device',
    'Consignment',
  ];
  const dhaka = (d: Date) => new Date(d.getTime() + 6 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
  const money = (c: number) => (c / 100).toFixed(2);
  const lines = [head.map(cell).join(',')];
  for (const o of orders) {
    lines.push(
      [
        o.number,
        dhaka(o.createdAt),
        o.shipName,
        o.email,
        o.shipPhone,
        o.status,
        o.paymentType,
        o.paymentStatus,
        o.paymentMethod,
        o.items.reduce((n, i) => n + i.quantity, 0),
        money(o.subtotal),
        money(o.discountTotal),
        money(o.shippingTotal),
        money(o.vatTotal),
        money(o.total),
        money(o.refundedTotal),
        o.discountCode ?? '',
        o.shippingMethod,
        o.deliveryZone,
        o.shipCity,
        o.shipRegion,
        o.source,
        o.device,
        o.trackingNumber,
      ]
        .map(cell)
        .join(','),
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="elysium-orders-${stamp}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
