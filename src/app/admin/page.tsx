import Link from 'next/link';
import { RevenueChart } from '@/components/admin/RevenueChart';
import { Card, Kpi, PageHeader, PeriodSwitch } from '@/components/admin/ui';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatMoney, formatTaka } from '@/lib/money';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/order-status';
import { PERIODS, change, dhakaKey, rangeFor } from '@/lib/analytics';
import { whatsappLink } from '@/lib/bd';
import { getSettingsFresh } from '@/lib/settings';
import { formatDate, formatWhen } from '@/lib/utils';

// The admin layout's title template only applies to child segments, so this page sets its own.
export const metadata = { title: { absolute: 'Dashboard · Elysium Admin' } };

type Props = { searchParams: Promise<{ period?: string }> };

const delta = change;

export default async function Dashboard({ searchParams }: Props) {
  await requireAdmin();
  const { period: requested } = await searchParams;
  const r = rangeFor(requested);
  const { start, prevStart, monthly } = r;
  const period = { id: r.id, label: r.label };
  const now = r.end;
  const bucket = monthly ? 'month' : 'day';

  const [cur, prev, series, categories, top, recent, unfulfilledOld, pendingReviews, openReturns, lowStock, soldOut, settings] = await Promise.all([
    db.$queryRaw<{ revenue: number; orders: number; units: number }[]>`
      SELECT COALESCE(SUM(o."total" - o."refundedTotal"), 0)::float8 AS revenue, COUNT(*)::int AS orders,
             COALESCE((SELECT SUM(i."quantity") FROM "OrderItem" i JOIN "Order" x ON x."id" = i."orderId" WHERE x."createdAt" >= ${start} AND x."status" <> 'cancelled'), 0)::int AS units
      FROM "Order" o WHERE o."createdAt" >= ${start} AND o."status" <> 'cancelled'`,
    db.$queryRaw<{ revenue: number; orders: number }[]>`
      SELECT COALESCE(SUM("total" - "refundedTotal"), 0)::float8 AS revenue, COUNT(*)::int AS orders
      FROM "Order" WHERE "createdAt" >= ${prevStart} AND "createdAt" < ${start} AND "status" <> 'cancelled'`,
    db.$queryRaw<{ k: string; revenue: number; orders: number }[]>`
      SELECT to_char(date_trunc(${bucket}, "createdAt" + interval '6 hours'), ${monthly ? 'YYYY-MM' : 'YYYY-MM-DD'}) AS k,
             SUM("total" - "refundedTotal")::float8 AS revenue, COUNT(*)::int AS orders
      FROM "Order" WHERE "createdAt" >= ${start} AND "status" <> 'cancelled' GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ category: string; revenue: number }[]>`
      SELECT i."category", SUM(i."price" * i."quantity")::float8 AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE o."createdAt" >= ${start} AND o."status" <> 'cancelled' GROUP BY 1 ORDER BY 2 DESC`,
    db.$queryRaw<{ productId: string; name: string; slug: string; units: number; revenue: number }[]>`
      SELECT i."productId", MAX(i."name") AS name, MAX(i."productSlug") AS slug, SUM(i."quantity")::int AS units, SUM(i."price" * i."quantity")::float8 AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE o."createdAt" >= ${start} AND o."status" <> 'cancelled' AND i."productId" IS NOT NULL
      GROUP BY 1 ORDER BY revenue DESC LIMIT 5`,
    db.order.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, number: true, shipName: true, shipRegion: true, total: true, status: true, paymentStatus: true, createdAt: true } }),
    db.order.count({ where: { status: 'unfulfilled', createdAt: { lt: new Date(now.getTime() - 2 * 86_400_000) } } }),
    db.review.count({ where: { status: 'pending' } }),
    db.returnRequest.count({ where: { status: { in: ['requested', 'received'] } } }),
    db.variant.findMany({
      where: { stock: { gt: 0, lte: db.variant.fields.reorderPoint }, product: { status: 'active' } },
      orderBy: { stock: 'asc' },
      take: 6,
      include: { product: { select: { id: true, name: true } } },
    }),
    db.variant.count({ where: { stock: 0, product: { status: 'active' } } }),
    getSettingsFresh(),
  ]);

  // Every Dhaka day (or month) in the period, with gaps as zero.
  const byKey = new Map(series.map((x) => [x.k, x]));
  const points = r.buckets.map((b) => ({ label: b.label, full: b.label, value: byKey.get(b.key)?.revenue ?? 0, orders: byKey.get(b.key)?.orders ?? 0 }));

  const c = cur[0]!;
  const p = prev[0]!;
  const aov = c.orders ? c.revenue / c.orders : 0;
  const prevAov = p.orders ? p.revenue / p.orders : 0;
  const catTotal = categories.reduce((s, x) => s + x.revenue, 0) || 1;
  const attention = [
    { n: unfulfilledOld, label: 'orders unfulfilled for more than 2 days', href: '/admin/orders?status=unfulfilled', tone: 'critical' as const },
    { n: openReturns, label: 'returns to process', href: '/admin/orders?status=returns', tone: 'attention' as const },
    { n: pendingReviews, label: 'reviews awaiting moderation', href: '/admin/reviews', tone: 'attention' as const },
    { n: soldOut, label: 'variants sold out', href: '/admin/inventory?filter=out', tone: 'neutral' as const },
  ].filter((a) => a.n > 0);
  // Store setup the shoppers can see: without these the footer and help page offer no way to reach you.
  const setup = [
    !settings.carePhone.trim() && 'Add a client care phone: the store shows no WhatsApp or call button',
    settings.carePhone.trim() && !whatsappLink(settings.carePhone) && 'Client care phone is not a Bangladeshi mobile, so WhatsApp is off',
    !settings.careEmail.trim() && 'Add a client care email: the help page shows no email address',
  ].filter((x): x is string => !!x);

  return (
    <>
      <PageHeader
        title="Dashboard"
        note={`${formatDate(now)} · Last ${period.label} · Dhaka time`}
        actions={
          <>
            <PeriodSwitch periods={PERIODS} current={period.id} href={(id) => `/admin?period=${id}`} />
            <Link href={`/admin/analytics?period=${period.id}`} className="btn btn-secondary h-10 text-[12px]">
              Full analytics
            </Link>
            <a href={`/admin/orders/export?since=${dhakaKey(start)}`} className="btn btn-secondary h-10 text-[12px]">
              Export orders
            </a>
          </>
        }
      />

      <section aria-label="Key figures" className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
        <Kpi label="Net revenue" value={formatTaka(c.revenue)} {...(() => { const d = delta(c.revenue, p.revenue); return { delta: d.text, good: d.good }; })()} />
        <Kpi label="Orders" value={c.orders.toLocaleString('en-IN')} {...(() => { const d = delta(c.orders, p.orders); return { delta: d.text, good: d.good }; })()} />
        <Kpi label="Average order value" value={formatTaka(aov)} {...(() => { const d = delta(aov, prevAov); return { delta: d.text, good: d.good }; })()} />
        <Kpi label="Units sold" value={c.units.toLocaleString('en-IN')} />
      </section>

      <div className="flex flex-wrap gap-4 max-md:order-2">
        <RevenueChart points={points} title={`Last ${period.label}`} />
        <section aria-labelledby="cat-title" className="card flex min-w-0 flex-[1_1_300px] flex-col gap-5 p-6">
          <div className="flex flex-col gap-1.5">
            <h2 id="cat-title" className="text-[14px] font-medium tracking-normal">
              Sales by category
            </h2>
            <span className="text-[12px] text-graphite">Share of revenue · last {period.label}</span>
          </div>
          {categories.length ? (
            <ul className="flex flex-col gap-4">
              {categories.slice(0, 7).map((x) => {
                const pct = (x.revenue / catTotal) * 100;
                return (
                  <li key={x.category} className="flex flex-col gap-[7px]">
                    <div className="flex justify-between text-[12px]">
                      <span>{x.category || 'Other'}</span>
                      <span className="tabular">
                        <span className="font-medium">{pct.toFixed(0)}%</span>
                        <span className="text-graphite"> · {formatMoney(x.revenue)}</span>
                      </span>
                    </div>
                    <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-mist">
                      <span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[13px] text-graphite">No sales in this period yet.</p>
          )}
        </section>
      </div>

      {/* Phones: this row dissolves so "Needs attention" can sit right under the key figures. */}
      <div className="flex flex-wrap gap-4 max-md:contents">
        <Card
          title="Recent orders"
          className="flex-[2_1_520px] max-md:order-3"
          pad={false}
          action={
            <Link href="/admin/orders" className="text-[12px] underline underline-offset-4">
              View all
            </Link>
          }
        >
          <ul className="md:hidden">
            {recent.map((o) => (
              <li key={o.id} className="relative flex flex-col gap-1.5 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/admin/orders/${o.number}`} className="text-[14px] font-medium after:absolute after:inset-0">
                    {o.number}
                  </Link>
                  <span className="tabular text-[14px] font-medium">{formatMoney(o.total)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-[12px] text-graphite">
                  <span className="truncate">
                    {o.shipName} · {o.shipRegion}
                  </span>
                  <span className="shrink-0" suppressHydrationWarning>
                    {formatWhen(o.createdAt)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Chip tone={PAYMENT_STATUS[o.paymentStatus]?.tone ?? 'neutral'}>{PAYMENT_STATUS[o.paymentStatus]?.label ?? o.paymentStatus}</Chip>
                  <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                </div>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Placed</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Fulfilment</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/admin/orders/${o.number}`} className="font-medium underline-offset-4 hover:underline">
                        {o.number}
                      </Link>
                    </td>
                    <td>{o.shipName}</td>
                    <td className="text-graphite" suppressHydrationWarning>
                      {formatWhen(o.createdAt)}
                    </td>
                    <td>
                      <Chip tone={PAYMENT_STATUS[o.paymentStatus]?.tone ?? 'neutral'}>{PAYMENT_STATUS[o.paymentStatus]?.label ?? o.paymentStatus}</Chip>
                    </td>
                    <td>
                      <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                    </td>
                    <td className="num">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Needs attention" className="flex-[1_1_300px] max-md:order-1">
          {setup.length ? (
            <ul className="mb-3 flex flex-col gap-2">
              {setup.map((t) => (
                <li key={t}>
                  <Link href="/admin/settings#store-details" className="flex min-h-11 items-center justify-between gap-3 rounded-control bg-attention-bg px-3.5 py-2.5 text-[13px] hover:underline hover:underline-offset-4">
                    <span>{t}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {attention.length ? (
            <ul className="flex flex-col gap-1">
              {attention.map((a) => (
                <li key={a.label}>
                  <Link href={a.href} className="flex min-h-11 items-center justify-between gap-3 text-[13px] hover:underline hover:underline-offset-4">
                    <span className="flex items-center gap-3">
                      <Chip tone={a.tone}>{a.n}</Chip>
                      {a.label}
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : setup.length ? null : (
            <p className="text-[13px] text-graphite">All clear. Nothing needs you right now.</p>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap gap-4 max-md:order-4">
        <Card title="Top products" note={`By revenue · last ${period.label}`} className="flex-[1_1_420px]" pad={false}>
          {top.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col" className="num">
                    Units
                  </th>
                  <th scope="col" className="num">
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody>
                {top.map((t, i) => (
                  <tr key={t.productId}>
                    <td>
                      <span className="tabular mr-3 text-graphite">{i + 1}</span>
                      <Link href={`/admin/products/${t.productId}`} className="hover:underline hover:underline-offset-4">
                        {t.name}
                      </Link>
                    </td>
                    <td className="num">{t.units}</td>
                    <td className="num">{formatMoney(t.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-6 py-8 text-[13px] text-graphite">No sales in this period yet.</p>
          )}
        </Card>
        <Card
          title="Running low"
          note="At or below each variant’s reorder point"
          className="flex-[1_1_420px]"
          pad={false}
          action={
            <Link href="/admin/inventory?filter=reorder" className="text-[12px] underline underline-offset-4">
              Inventory
            </Link>
          }
        >
          {lowStock.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Variant</th>
                  <th scope="col" className="num">
                    In stock
                  </th>
                </tr>
              </thead>
              <tbody>
                {lowStock.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <Link href={`/admin/products/${v.product.id}`} className="hover:underline hover:underline-offset-4">
                        {v.product.name}
                      </Link>
                      <span className="text-graphite">
                        {' '}
                        · {v.colour}, {v.size}
                      </span>
                    </td>
                    <td className="num">
                      <Chip tone={v.stock <= 2 ? 'critical' : 'attention'}>{v.stock} left</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-6 py-8 text-[13px] text-graphite">Stock levels are healthy.</p>
          )}
        </Card>
      </div>
    </>
  );
}
