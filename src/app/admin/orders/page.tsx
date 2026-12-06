import type { Prisma } from '@prisma/client';
import Link from 'next/link';
import { after } from 'next/server';
import { OrdersTable } from '@/components/admin/OrdersTable';
import { Empty, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { DownloadIcon, SearchIcon } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { formatWhen } from '@/lib/utils';
import { COURIER_LABELS, SHIPMENT_STATUS, isCourier } from '@/lib/courier-meta';
import { enabledCouriers } from '@/lib/couriers';
import { syncIfDue } from '@/lib/couriers/shipments';

export const metadata = { title: 'Orders' };

const PER_PAGE = 25;
const TABS = [
  { id: 'all', label: 'All' },
  { id: 'unfulfilled', label: 'Unfulfilled' },
  { id: 'fulfilled', label: 'Fulfilled' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cod', label: 'Cash to collect' },
  { id: 'returns', label: 'Returns' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

type Props = { searchParams: Promise<{ status?: string; q?: string; page?: string }> };

const OPEN_RETURN: Prisma.OrderWhereInput = { returns: { some: { status: { in: ['requested', 'received'] } } } };
// Cash-on-delivery parcels the courier still has to collect for.
const COD_DUE: Prisma.OrderWhereInput = { paymentType: 'cod', paymentStatus: 'pending', status: { in: ['unfulfilled', 'fulfilled'] } };

export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin();
  after(syncIfDue);
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.status)?.id ?? 'all';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));

  const digits = q.replace(/\D/g, '').replace(/^(?:88)?0/, '');
  const search: Prisma.OrderWhereInput = q
    ? {
        OR: [
          { number: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { shipName: { contains: q, mode: 'insensitive' } },
          { trackingNumber: { contains: q, mode: 'insensitive' } },
          { shipRegion: { equals: q, mode: 'insensitive' } },
          ...(digits.length >= 5 ? [{ shipPhone: { contains: digits } }] : []),
        ],
      }
    : {};
  const scope: Prisma.OrderWhereInput = tab === 'all' ? {} : tab === 'returns' ? OPEN_RETURN : tab === 'cod' ? COD_DUE : { status: tab };
  const where: Prisma.OrderWhereInput = { AND: [search, scope] };

  const [orders, total, byStatus, returns, cod, couriers] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: {
        items: { select: { quantity: true } },
        returns: { where: { status: { in: ['requested', 'received'] } }, select: { id: true } },
        shipments: { where: { active: true }, select: { courier: true, status: true }, take: 1 },
      },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ['status'], where: search, _count: { _all: true } }),
    db.order.count({ where: { AND: [search, OPEN_RETURN] } }),
    db.order.aggregate({ where: { AND: [search, COD_DUE] }, _count: { _all: true }, _sum: { total: true } }),
    enabledCouriers(),
  ]);

  const counts: Record<string, number> = { returns, cod: cod._count._all };
  for (const s of byStatus) counts[s.status] = s._count._all;
  counts.all = byStatus.reduce((n, s) => n + s._count._all, 0);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status: tab === 'all' ? undefined : tab, q: q || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/orders${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title="Orders"
        note={`${counts.all.toLocaleString('en-IN')} orders${q ? ` matching “${q}”` : ''} · ${(counts.unfulfilled ?? 0).toLocaleString('en-IN')} to fulfil · ${formatMoney(cod._sum.total ?? 0)} cash on delivery still to collect`}
        actions={
          <a href={`/admin/orders/export${tab !== 'all' ? `?status=${tab}` : ''}`} className="btn btn-secondary h-10 text-[12px]">
            <DownloadIcon />
            Export CSV
          </a>
        }
      />
      <section className="card min-w-0" aria-label="Order list">
        <Tabs items={TABS.map((t) => ({ href: link({ status: t.id === 'all' ? undefined : t.id, page: 1 }), label: t.label, count: counts[t.id] ?? 0, current: t.id === tab }))} />
        <form role="search" className="flex flex-wrap items-center gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
          {tab !== 'all' ? <input type="hidden" name="status" value={tab} /> : null}
          <div className="relative max-w-[380px] flex-[1_1_200px] max-md:max-w-none">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="order-q" className="sr-only">
              Search orders
            </label>
            <input id="order-q" name="q" type="search" defaultValue={q} placeholder="Order, name, email, mobile, district or consignment" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">
            Search
          </button>
          {q ? (
            <Link href={link({ q: undefined, page: 1 })} className="text-[12px] underline underline-offset-4">
              Clear search
            </Link>
          ) : null}
        </form>
        {orders.length ? (
          <OrdersTable
            couriersOn={couriers.size > 0}
            rows={orders.map((o) => ({
              id: o.id,
              number: o.number,
              name: o.shipName,
              email: o.email,
              placed: formatWhen(o.createdAt),
              items: o.items.reduce((n, i) => n + i.quantity, 0),
              total: o.total,
              status: o.status,
              paymentStatus: o.paymentStatus,
              openReturn: o.returns.length > 0,
              shippingMethod: o.shippingMethod,
              paymentType: o.paymentType,
              district: o.shipRegion,
              courier: o.shipments[0] && isCourier(o.shipments[0].courier) ? `${COURIER_LABELS[o.shipments[0].courier]} · ${(SHIPMENT_STATUS[o.shipments[0].status]?.label ?? o.shipments[0].status).toLowerCase()}` : '',
            }))}
          />
        ) : (
          <Empty>{q ? `No orders match “${q}”.` : 'No orders here yet.'}</Empty>
        )}
        <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
      </section>
    </>
  );
}
