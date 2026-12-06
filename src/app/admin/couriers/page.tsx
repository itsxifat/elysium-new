import Link from 'next/link';
import { after } from 'next/server';
import { CourierAccountCard, RouteTester, RoutingSettingsForm, RulesEditor, SyncButton, type AccountView, type RuleView } from '@/components/admin/CourierForms';
import { PageHeader } from '@/components/admin/ui';
import { ShieldIcon } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { API_FIELDS, COURIERS, COURIER_LABELS, COURIER_SWATCH, FINAL_SHIPMENT, PANEL_FIELDS, ROUTE_ZONES, isCourier, type Courier } from '@/lib/courier-meta';
import { getAccountRow, getCourierConfig, parseSplit } from '@/lib/couriers';
import { syncIfDue } from '@/lib/couriers/shipments';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { unseal } from '@/lib/secrets';
import { absoluteUrl } from '@/lib/site';
import { cn, formatWhen } from '@/lib/utils';

export const metadata = { title: 'Couriers' };

function ruleSummary(r: { zones: string[]; districts: string[]; payments: string[]; methods: string[]; minTotal: number | null; maxTotal: number | null }) {
  const parts: string[] = [];
  parts.push(r.zones.length ? r.zones.map((z) => ROUTE_ZONES.find((x) => x.id === z)?.label ?? z).join(' or ') : 'Anywhere');
  if (r.districts.length) parts.push(r.districts.length <= 3 ? r.districts.join(', ') : `${r.districts.length} districts`);
  if (r.payments.length === 1) parts.push(r.payments[0] === 'cod' ? 'Cash on delivery' : 'Paid online');
  if (r.methods.length === 1) parts.push(r.methods[0] === 'express' ? 'Express' : 'Standard delivery');
  if (r.minTotal != null && r.maxTotal != null) parts.push(`${formatMoney(r.minTotal)} to ${formatMoney(r.maxTotal)}`);
  else if (r.minTotal != null) parts.push(`${formatMoney(r.minTotal)} and over`);
  else if (r.maxTotal != null) parts.push(`up to ${formatMoney(r.maxTotal)}`);
  return parts.join(' · ');
}

type Conditions = { enabled: boolean; zones: string[]; districts: string[]; payments: string[]; methods: string[]; minTotal: number | null; maxTotal: number | null };

/** Whether rule a takes every order rule b could match (so b, further down, never gets one). */
function covers(a: Conditions, b: Conditions) {
  const set = (x: string[], y: string[]) => !x.length || (y.length > 0 && y.every((v) => x.includes(v)));
  // Cautious: it only says so when certain. (Outside Dhaka does cover a Chattogram-only rule, but isn't flagged.)
  return (
    set(a.zones, b.zones) &&
    set(a.districts, b.districts) &&
    set(a.payments, b.payments) &&
    set(a.methods, b.methods) &&
    (a.minTotal == null || (b.minTotal != null && b.minTotal >= a.minTotal)) &&
    (a.maxTotal == null || (b.maxTotal != null && b.maxTotal <= a.maxTotal))
  );
}

export default async function CouriersPage() {
  await requireAdmin();
  after(syncIfDue);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [rows, rules, cfg, stats, open] = await Promise.all([
    Promise.all(COURIERS.map((c) => getAccountRow(c))),
    db.courierRule.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
    getCourierConfig(),
    db.shipment.groupBy({ by: ['courier', 'status'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    db.shipment.groupBy({ by: ['courier'], where: { active: true, status: { notIn: FINAL_SHIPMENT } }, _count: { _all: true }, _sum: { codAmount: true } }),
  ]);
  const sent = rules.length
    ? await db.shipment.groupBy({ by: ['ruleId', 'courier'], where: { ruleId: { in: rules.map((r) => r.id) }, active: true }, _count: { _all: true } })
    : [];

  const accounts: AccountView[] = await Promise.all(
    rows.map(async (row) => {
      const provider = row.provider as Courier;
      const secrets = await unseal<Record<string, string>>(row.secrets, {});
      const fields = [...API_FIELDS[provider], ...PANEL_FIELDS[provider]];
      return {
        provider,
        enabled: row.enabled,
        sandbox: row.sandbox,
        storeId: row.storeId,
        stores: (Array.isArray(row.stores) ? row.stores : []) as { id: string; name: string }[],
        values: Object.fromEntries(fields.filter((f) => !f.secret).map((f) => [f.key, secrets[f.key] ?? ''])),
        saved: Object.fromEntries(fields.filter((f) => f.secret).map((f) => [f.key, Boolean(secrets[f.key])])),
        hasApi: API_FIELDS[provider].every((f) => secrets[f.key]),
        hasPanel: provider === 'pathao' ? Boolean(secrets.username && secrets.password) : PANEL_FIELDS[provider].every((f) => secrets[f.key]),
        checkOk: row.checkOk,
        checkMessage: row.checkMessage,
        checked: row.checkedAt ? formatWhen(row.checkedAt) : '',
        webhookUrl: absoluteUrl(`/api/couriers/${provider}/webhook/${row.webhookKey}`),
      };
    }),
  );
  const enabled = accounts.filter((a) => a.enabled && a.hasApi).map((a) => a.provider);

  const ruleViews: RuleView[] = rules.map((r, i) => {
    const split = parseSplit(r.split);
    const blocker = r.enabled ? rules.slice(0, i).findIndex((a) => a.enabled && covers(a, r)) : -1;
    return {
      shadowedBy: blocker >= 0 ? `Never used: rule ${blocker + 1}, “${rules[blocker]!.name}”, takes these orders first. Move this rule above it.` : '',
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      zones: r.zones,
      districts: r.districts,
      payments: r.payments,
      methods: r.methods,
      minTotal: r.minTotal,
      maxTotal: r.maxTotal,
      split,
      summary: ruleSummary(r),
      sent: split.map((s) => ({ courier: s.courier, count: sent.find((x) => x.ruleId === r.id && x.courier === s.courier)?._count._all ?? 0 })),
    };
  });

  // Last 30 days, per courier: how many went out, how many reached the customer, how many came back.
  const perf = COURIERS.map((c) => {
    const n = (states: string[]) => stats.filter((s) => s.courier === c && states.includes(s.status)).reduce((x, s) => x + s._count._all, 0);
    const booked = n(['booked', 'in_transit', 'hold', 'delivered', 'partial', 'returning', 'returned']);
    const delivered = n(['delivered', 'partial']);
    const returned = n(['returned']);
    const o = open.find((x) => x.courier === c);
    return { c, booked, delivered, returned, moving: o?._count._all ?? 0, cash: o?._sum.codAmount ?? 0, rate: delivered + returned ? delivered / (delivered + returned) : null };
  }).filter((p) => p.booked || enabled.includes(p.c));

  return (
    <>
      <PageHeader
        title="Couriers"
        note="Book parcels with Steadfast, Pathao and CarryBee, and decide which orders each one carries."
        actions={
          <>
            <Link href="/admin/fraud-check" className="btn btn-secondary h-10 text-[12px]">
              <ShieldIcon />
              Fraud check
            </Link>
            {enabled.length ? <SyncButton /> : null}
          </>
        }
      />

      {perf.length ? (
        <section className="card min-w-0" aria-labelledby="perf-title">
          <div className="card-head">
            <div className="flex flex-col gap-1">
              <h2 id="perf-title" className="card-title">
                Last 30 days
              </h2>
              <span className="text-[12px] text-graphite">Success counts parcels the customer took against parcels that came back.</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="table rtable" style={{ '--rt-cols': 3 } as React.CSSProperties}>
              <thead>
                <tr>
                  <th scope="col">Courier</th>
                  <th scope="col" className="num">
                    Parcels
                  </th>
                  <th scope="col" className="num">
                    Delivered
                  </th>
                  <th scope="col" className="num">
                    Returned
                  </th>
                  <th scope="col" className="w-[24%]">
                    Success
                  </th>
                  <th scope="col" className="num">
                    On the way
                  </th>
                  <th scope="col" className="num">
                    Cash with courier
                  </th>
                </tr>
              </thead>
              <tbody>
                {perf.map((p) => (
                  <tr key={p.c}>
                    <th scope="row" className="font-medium">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-full', COURIER_SWATCH[p.c])} />
                        {COURIER_LABELS[p.c]}
                        {!enabled.includes(p.c) ? <span className="text-[12px] font-normal text-graphite">off</span> : null}
                      </span>
                    </th>
                    <td className="num" data-label="Parcels">
                      {p.booked}
                    </td>
                    <td className="num" data-label="Delivered">
                      {p.delivered}
                    </td>
                    <td className="num" data-label="Returned">
                      {p.returned}
                    </td>
                    <td data-label="Success">
                      {p.rate == null ? (
                        <span className="text-[12px] text-graphite">Nothing finished yet</span>
                      ) : (
                        <span className="flex items-center gap-3">
                          <span className="tabular w-10 shrink-0 font-medium">{Math.round(p.rate * 100)}%</span>
                          <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-critical-bg max-md:hidden" aria-hidden="true">
                            <span className="h-full rounded-full bg-ink" style={{ width: `${p.rate * 100}%` }} />
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="num" data-label="On the way">
                      {p.moving}
                    </td>
                    <td className="num" data-label="Cash with courier">
                      {formatMoney(p.cash)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => (
          <CourierAccountCard key={a.provider} a={a} />
        ))}
      </div>

      <RulesEditor rules={ruleViews} ready={enabled.length > 0} />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <RoutingSettingsForm
            v={{
              fallback: isCourier(cfg.fallback) ? cfg.fallback : '',
              suburbDistricts: cfg.suburbDistricts,
              suburbAreas: cfg.suburbAreas,
              pieceGrams: cfg.pieceGrams,
              hasBdKey: Boolean(cfg.bdCourierKey),
              enabled,
            }}
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <RouteTester />
        </div>
      </div>
    </>
  );
}
