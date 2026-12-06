import Link from 'next/link';
import { Heatmap, TrendChart } from '@/components/admin/RevenueChart';
import { Bar, BarList, Card, Kpi, PageHeader, PeriodSwitch } from '@/components/admin/ui';
import { PERIODS, change, getAnalytics, rangeFor } from '@/lib/analytics';
import { requireAdmin } from '@/lib/auth';
import { formatTaka } from '@/lib/money';
import { DEVICE_LABELS, SOURCE_LABELS, type Device, type TrafficSource } from '@/lib/track';
import { formatDate, plural } from '@/lib/utils';
import { PAYMENT_LABELS, type PaymentType } from '@/lib/validation';
import { SEQUENTIAL_RAMP } from '@/lib/viz';

export const metadata = { title: 'Analytics' };

type Props = { searchParams: Promise<{ period?: string }> };

const pct = (n: number, d: number, digits = 1) => (d ? `${((n / d) * 100).toFixed(digits)}%` : '—');
const num = (n: number) => Math.round(n).toLocaleString('en-IN');
const money = (n: number) => formatTaka(n);

export default async function AnalyticsPage({ searchParams }: Props) {
  await requireAdmin();
  const { period } = await searchParams;
  const r = rangeFor(period);
  const a = await getAnalytics(r);
  const { cur, prev, trafficCur: t, trafficPrev: tp } = a;

  const aov = cur.orders ? cur.revenue / cur.orders : 0;
  const prevAov = prev.orders ? prev.revenue / prev.orders : 0;
  const conv = t.sessions ? cur.orders / t.sessions : 0;
  const prevConv = tp.sessions ? prev.orders / tp.sessions : 0;
  const repeatShare = cur.orders ? a.mix.repeat.orders / cur.orders : 0;
  const marginBase = cur.revenue - cur.vat;
  const grossMargin = marginBase > 0 ? (marginBase - cur.cost) / marginBase : 0;
  const d = (x: number, y: number) => change(x, y);

  // Funnel: event counts, not unique people (the counters are cookieless). Product views are
  // left out of the steps because one session usually views several products.
  const funnel = [
    { label: 'Sessions', n: t.sessions },
    { label: 'Added to bag', n: t.addToBags },
    { label: 'Checkout started', n: t.checkouts },
    { label: 'Orders placed', n: cur.orders },
  ];

  const sourceRows = (Object.keys(SOURCE_LABELS) as TrafficSource[])
    .map((s) => {
      const sessions = a.sources.sessions.find((x) => x.source === s)?.sessions ?? 0;
      const o = a.sources.orders.find((x) => x.source === s);
      return { id: s, label: SOURCE_LABELS[s], sessions, orders: o?.orders ?? 0, revenue: o?.revenue ?? 0 };
    })
    .sort((x, y) => y.revenue - x.revenue);

  // One plain takeaway under the sources table: where visits come from, and what converts best.
  const sourceSessions = sourceRows.reduce((n, x) => n + x.sessions, 0);
  const busiest = [...sourceRows].sort((x, y) => y.sessions - x.sessions)[0];
  const bestConv = sourceRows.filter((x) => x.sessions >= 100).sort((x, y) => y.orders / y.sessions - x.orders / x.sessions)[0];
  const sourceNote =
    busiest && busiest.sessions
      ? `${busiest.label} brings the most visits, ${pct(busiest.sessions, sourceSessions, 0)} of sessions, and converts at ${pct(busiest.orders, busiest.sessions, 2)}.` +
        (bestConv && bestConv.id !== busiest.id ? ` ${bestConv.label} converts best, at ${pct(bestConv.orders, bestConv.sessions, 2)}.` : '')
      : null;

  const deviceRows = (Object.keys(DEVICE_LABELS) as Device[])
    .map((dv) => {
      const sessions = a.devices.sessions.find((x) => x.device === dv)?.sessions ?? 0;
      const o = a.devices.orders.find((x) => x.device === dv);
      return { id: dv, label: DEVICE_LABELS[dv], sessions, orders: o?.orders ?? 0, revenue: o?.revenue ?? 0 };
    })
    .sort((x, y) => y.sessions - x.sessions);
  const deviceSessions = deviceRows.reduce((s, x) => s + x.sessions, 0);

  const geoTotal = a.geo.divisions.reduce((s, x) => s + x.revenue, 0);
  const dhaka = a.geo.districts.find((x) => x.district === 'Dhaka');
  const payTotal = a.pay.mix.reduce((s, x) => s + x.orders, 0);
  const products = a.prods.filter((p) => p.views || p.units).slice(0, 12);
  const returnTotal = a.ret.reduce((s, x) => s + x.requests, 0);
  const cohortMax = Math.max(
    0.01,
    ...a.coh.flatMap((c) => [1, 2, 3, 4, 5].filter((k) => k < c.age && c.size).map((k) => c.counts[k]! / c.size)),
  );
  const heatTotal = a.heat.flat().reduce((s, v) => s + v, 0);

  return (
    <>
      <PageHeader
        title="Analytics"
        note={`${formatDate(r.start)} – ${formatDate(r.end)} · Dhaka time · cancelled orders excluded`}
        actions={<PeriodSwitch periods={PERIODS} current={r.id} href={(id) => `/admin/analytics?period=${id}`} />}
      />

      {/* Two rows of three: what was sold, then who came and how many bought. */}
      <section aria-label="Key figures" className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:gap-3">
        <Kpi label="Net revenue" value={money(cur.revenue)} delta={d(cur.revenue, prev.revenue).text} good={d(cur.revenue, prev.revenue).good} />
        <Kpi label="Orders" value={num(cur.orders)} delta={d(cur.orders, prev.orders).text} good={d(cur.orders, prev.orders).good} />
        <Kpi label="Average order" value={money(aov)} delta={d(aov, prevAov).text} good={d(aov, prevAov).good} />
        <Kpi label="Sessions" value={num(t.sessions)} delta={d(t.sessions, tp.sessions).text} good={d(t.sessions, tp.sessions).good} />
        <Kpi label="Conversion rate" value={pct(cur.orders, t.sessions, 2)} delta={d(conv, prevConv).text} good={d(conv, prevConv).good} />
        <Kpi label="New customers" value={num(a.newCur)} delta={d(a.newCur, a.newPrev).text} good={d(a.newCur, a.newPrev).good} />
      </section>

      <div className="flex flex-wrap gap-4">
        <TrendChart
          title="Net revenue"
          note={`Last ${r.label} against the ${r.label} before`}
          className="flex-[2_1_560px]"
          partialLast
          partialLabel={r.monthly ? 'This month so far' : 'Today so far'}
          points={a.points.map((p) => ({ label: p.label, value: p.revenue, previous: p.prevRevenue, detail: `${plural(p.orders, 'order')} · ${num(p.sessions)} sessions` }))}
        />
        <Card title="Conversion funnel" note="Events in the period. Each step shows the share of the step before." className="flex-[1_1_320px]">
          <ol className="flex flex-col gap-4">
            {funnel.map((f, i) => {
              const top = funnel[0]!.n || 1;
              const prevN = i ? funnel[i - 1]!.n : 0;
              return (
                <li key={f.label} className="flex flex-col gap-2">
                  <div className="flex justify-between gap-3 text-[12px]">
                    <span>{f.label}</span>
                    <span className="tabular">
                      <span className="font-medium">{num(f.n)}</span>
                      {i ? <span className="text-graphite"> · {pct(f.n, prevN)}</span> : null}
                    </span>
                  </div>
                  <Bar pct={(f.n / top) * 100} lead={i === 0} />
                </li>
              );
            })}
          </ol>
          <p className="mt-5 border-t border-hairline pt-4 text-[12px] leading-relaxed text-graphite">
            {pct(cur.orders, t.sessions, 2)} of sessions end in an order. {pct(t.checkouts - cur.orders, t.checkouts, 0)} of started checkouts are not completed. Visitors
            view {t.sessions ? (t.productViews / t.sessions).toFixed(1) : '0'} products per session.
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-4">
        <Card title="Traffic sources" note="Sessions, and the orders and revenue they brought" className="flex-[2_1_560px]" pad={false}>
          <div className="overflow-x-auto">
            <table className="table rtable [--rt-cols:4]">
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col" className="num">
                    Sessions
                  </th>
                  <th scope="col" className="num">
                    Orders
                  </th>
                  <th scope="col" className="num">
                    Conversion
                  </th>
                  <th scope="col" className="num">
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody>
                {sourceRows.map((s) => (
                  <tr key={s.id}>
                    <td className="max-md:font-medium">{s.label}</td>
                    <td className="num" data-label="Sessions">
                      {num(s.sessions)}
                    </td>
                    <td className="num" data-label="Orders">
                      {num(s.orders)}
                    </td>
                    <td className="num" data-label="Conversion">
                      {pct(s.orders, s.sessions, 2)}
                    </td>
                    <td className="num" data-label="Revenue">
                      {money(s.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sourceNote ? <p className="border-t border-hairline px-6 py-4 text-[12px] leading-relaxed text-graphite max-md:px-[18px]">{sourceNote}</p> : null}
        </Card>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Card title="Devices" note="Share of sessions · conversion">
            <BarList
              rows={deviceRows.map((x) => ({
                key: x.id,
                label: x.label,
                value: x.sessions,
                display: pct(x.sessions, deviceSessions, 0),
                detail: `${pct(x.orders, x.sessions, 2)} convert`,
              }))}
            />
          </Card>
          <Card title="Payment methods" note="Share of orders" className="flex-1">
            <BarList
              rows={a.pay.mix.map((x) => ({
                key: x.type,
                label: PAYMENT_LABELS[x.type as PaymentType] ?? x.type,
                value: x.orders,
                display: pct(x.orders, payTotal, 0),
                detail: money(x.revenue),
              }))}
            />
            <p className="mt-5 border-t border-hairline pt-4 text-[12px] leading-relaxed text-graphite">
              {a.pay.refused
                ? `${plural(a.pay.refused, 'cash-on-delivery parcel')} refused at the door (${pct(a.pay.refused, a.pay.cod)} of COD orders). Courier fees on refusals are a cost of COD.`
                : 'No cash-on-delivery parcels refused in this period.'}
            </p>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <Card title="Revenue by division" note={dhaka ? `Dhaka district alone: ${pct(dhaka.revenue, geoTotal, 0)} of revenue` : undefined} className="flex-[1_1_360px]">
          <BarList
            rows={a.geo.divisions.map((x) => ({ key: x.name, label: x.name, value: x.revenue, display: pct(x.revenue, geoTotal, 0), detail: money(x.revenue) }))}
          />
        </Card>
        <Card title="Top districts" note="By revenue" className="flex-[1_1_360px]" pad={false}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">District</th>
                <th scope="col" className="num">
                  Orders
                </th>
                <th scope="col" className="num">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {a.geo.districts.slice(0, 8).map((x) => (
                <tr key={x.district}>
                  <td>{x.district}</td>
                  <td className="num">{num(x.orders)}</td>
                  <td className="num">{money(x.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col">
          <Heatmap grid={a.heat} title="When customers order" note={`${num(heatTotal)} orders by day and hour, Dhaka time`} />
        </div>
        <Card title="Customers" note="First orders against repeat orders" className="flex-[1_1_300px]">
          <BarList
            rows={[
              { key: 'first', label: 'First orders', value: a.mix.first.orders, display: num(a.mix.first.orders), detail: money(a.mix.first.revenue) },
              { key: 'repeat', label: 'Repeat orders', value: a.mix.repeat.orders, display: num(a.mix.repeat.orders), detail: money(a.mix.repeat.revenue) },
            ]}
          />
          <dl className="mt-5 flex flex-col gap-2.5 border-t border-hairline pt-4 text-[13px]">
            {[
              ['Repeat share of orders', pct(repeatShare, 1)],
              ['Customers who ordered', num(cur.customers)],
              ['Gross margin, after VAT', `${(grossMargin * 100).toFixed(1)}%`],
              ['VAT collected (included in prices)', money(cur.vat)],
              ['Refunded', money(cur.refunds)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-graphite">{k}</dt>
                <dd className="tabular">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card title="Product performance" note="Views and add-to-bag events from the store, units and revenue from orders" pad={false}>
        <div className="overflow-x-auto">
          <table className="table rtable">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col" className="num">
                  Views
                </th>
                <th scope="col" className="num">
                  Added to bag
                </th>
                <th scope="col" className="num">
                  Units sold
                </th>
                <th scope="col" className="num">
                  View to sale
                </th>
                <th scope="col" className="num">
                  Returned
                </th>
                <th scope="col" className="num">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline hover:underline-offset-4">
                      {p.name}
                    </Link>
                    <span className="block text-[12px] text-graphite">{p.category}</span>
                  </td>
                  <td className="num" data-label="Views">
                    {num(p.views)}
                  </td>
                  <td className="num" data-label="Added to bag">
                    {num(p.addToBags)} <span className="text-graphite">· {pct(p.addToBags, p.views, 0)}</span>
                  </td>
                  <td className="num" data-label="Units sold">
                    {num(p.units)}
                  </td>
                  <td className="num" data-label="View to sale">
                    {pct(p.units, p.views)}
                  </td>
                  <td className="num" data-label="Returned">
                    {p.returned ? `${num(p.returned)} · ${pct(p.returned, p.units, 0)}` : '—'}
                  </td>
                  <td className="num" data-label="Revenue">
                    {money(p.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap gap-4">
        <Card
          title="Retention by first-order month"
          note="Share of each month’s new customers who ordered again in later months. Dotted cells are months still in progress."
          className="flex-[2_1_560px]"
          pad={false}
        >
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">First order</th>
                  <th scope="col" className="num">
                    Customers
                  </th>
                  {[1, 2, 3, 4, 5].map((k) => (
                    <th key={k} scope="col" className="num">
                      Month {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.coh.map((c) => (
                  <tr key={c.key}>
                    <th scope="row" className="text-left text-[13px] font-normal text-ink">
                      {c.label}
                    </th>
                    <td className="num">{num(c.size)}</td>
                    {[1, 2, 3, 4, 5].map((k) => {
                      if (k > c.age) return <td key={k} className="num text-ash" aria-label="Not yet" />;
                      const share = c.size ? c.counts[k]! / c.size : 0;
                      // Scaled to the best finished month in the table. Ink text stays readable on steps 1-4.
                      const step = share <= 0 ? 0 : Math.min(4, 1 + Math.floor((share / cohortMax) * 3.999));
                      return (
                        <td key={k} className="num">
                          <span
                            className={`inline-flex min-w-[60px] justify-end rounded-[8px] border-[1.5px] px-2 py-1 ${k === c.age ? 'border-dotted border-field text-graphite' : 'border-transparent'}`}
                            style={{ background: k === c.age ? undefined : SEQUENTIAL_RAMP[step] }}
                            title={k === c.age ? 'Month in progress' : undefined}
                          >
                            {(share * 100).toFixed(1)}%
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Return reasons" note={`${plural(returnTotal, 'return request')} in the period`} className="flex-[1_1_300px]">
          <BarList
            rows={a.ret.map((x) => ({ key: x.reason, label: x.reason, value: x.requests, display: num(x.requests), detail: x.refunded ? `${money(x.refunded)} refunded` : undefined }))}
            empty="No returns requested in this period."
          />
        </Card>
      </div>

      <p className="text-[12px] leading-relaxed text-graphite">
        Traffic is counted without cookies or personal data: a session lasts until the browser tab closes, and bots are filtered out. Ad blockers can hide some
        visits, so conversion rates may read slightly high.
      </p>
    </>
  );
}
