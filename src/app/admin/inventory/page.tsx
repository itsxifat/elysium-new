import Link from 'next/link';
import { draftFromSuggestions } from '@/actions/admin-inventory';
import { ReorderSettings, StockAdjust } from '@/components/admin/InventoryControls';
import { Card, Empty, Kpi, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { SearchIcon } from '@/components/icons';
import { Chip, Swatch } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { VELOCITY_DAYS, plan, stockRows, type Planned } from '@/lib/reorder';
import { plural } from '@/lib/utils';

export const metadata = { title: 'Inventory' };

const PER_PAGE = 40;
const TABS = [
  { id: 'all', label: 'All variants' },
  { id: 'reorder', label: 'Reorder' },
  { id: 'low', label: 'At reorder point' },
  { id: 'out', label: 'Sold out' },
  { id: 'waiting', label: 'Customers waiting' },
  { id: 'settings', label: 'Reorder settings' },
] as const;
type TabId = (typeof TABS)[number]['id'];

type Props = { searchParams: Promise<{ filter?: string; q?: string; page?: string }> };

const FILTER: Record<TabId, (r: Planned) => boolean> = {
  all: () => true,
  reorder: (r) => r.productStatus === 'active' && !!r.reason,
  low: (r) => r.stock > 0 && r.stock <= r.reorderPoint,
  out: (r) => r.stock <= 0,
  waiting: (r) => r.waiting > 0,
  settings: () => true,
};

const cover = (r: Planned) => (r.cover == null ? (r.stock > 0 ? 'No recent sales' : '—') : r.cover < 1 ? 'Under a day' : `${Math.round(r.cover)} days`);

export default async function InventoryPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const tab: TabId = TABS.find((t) => t.id === sp.filter)?.id ?? 'all';
  const q = (sp.q ?? '').trim().toLowerCase().slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));

  const [rows, incomingValue] = await Promise.all([
    stockRows(),
    db.$queryRaw<{ units: number; value: number }[]>`
      SELECT COALESCE(SUM(l."quantity" - l."received"), 0)::int AS units, COALESCE(SUM((l."quantity" - l."received") * l."unitCost"), 0)::float8 AS value
      FROM "PurchaseOrderLine" l JOIN "PurchaseOrder" po ON po."id" = l."poId" WHERE po."status" IN ('ordered', 'partial')`,
  ]);
  const planned = rows.map(plan);
  const searched = q ? planned.filter((r) => `${r.product} ${r.colour} ${r.size} ${r.sku}`.toLowerCase().includes(q)) : planned;
  const list = searched.filter(FILTER[tab]);
  if (tab !== 'all' && tab !== 'settings') list.sort((a, b) => (a.cover ?? (a.stock <= 0 ? -1 : 1e9)) - (b.cover ?? (b.stock <= 0 ? -1 : 1e9)));
  const counts = Object.fromEntries(TABS.map((t) => [t.id, searched.filter(FILTER[t.id]).length])) as Record<TabId, number>;
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const active = planned.filter((r) => r.productStatus !== 'archived');
  const units = active.reduce((n, r) => n + Math.max(0, r.stock), 0);
  const costValue = active.reduce((n, r) => n + Math.max(0, r.stock) * r.cost, 0);
  const sold = active.reduce((n, r) => n + r.sold, 0);
  const turnoverDays = sold ? Math.round(units / (sold / VELOCITY_DAYS)) : null;
  const inc = incomingValue[0]!;

  // Reorder suggestions grouped by supplier, for one-click draft purchase orders.
  const bySupplier = new Map<string, { name: string; lines: Planned[] }>();
  if (tab === 'reorder') {
    for (const r of list) {
      if (!r.supplierId) continue;
      const g = bySupplier.get(r.supplierId) ?? { name: r.supplier ?? 'Supplier', lines: [] };
      g.lines.push(r);
      bySupplier.set(r.supplierId, g);
    }
  }

  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { filter: tab === 'all' ? undefined : tab, q: q || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/inventory${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title="Inventory"
        note="Every change is recorded in the stock ledger. Customers waiting on a sold-out size are notified when it’s back."
        actions={
          <>
            <Link href="/admin/inventory/movements" className="btn btn-secondary h-10 text-[12px]">
              Stock ledger
            </Link>
            <Link href="/admin/purchase-orders/new" className="btn btn-primary h-10 text-[12px]">
              New purchase order
            </Link>
          </>
        }
      />
      <section aria-label="Stock summary" className="grid grid-cols-[repeat(auto-fit,minmax(min(190px,100%),1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
        <Kpi label="Units in stock" value={units.toLocaleString('en-IN')} hint={`${formatMoney(Math.round(costValue))} at cost`} />
        <Kpi label="Sold, last 30 days" value={sold.toLocaleString('en-IN')} hint={turnoverDays != null ? `Stock lasts about ${turnoverDays} days at this pace` : 'No sales yet'} />
        <Kpi label="To reorder" value={String(counts.reorder)} hint={`${counts.out} sold out · ${counts.waiting} with customers waiting`} />
        <Kpi label="On order" value={inc.units.toLocaleString('en-IN')} hint={`${formatMoney(Math.round(inc.value))} on open purchase orders`} />
      </section>

      {tab === 'reorder' && bySupplier.size ? (
        <Card title="Draft purchase orders from these suggestions" note="Quantities cover the supplier’s lead time plus 30 days of sales. You can edit them before ordering.">
          <ul className="flex flex-col divide-y divide-hairline">
            {[...bySupplier].map(([supplierId, g]) => (
              <li key={supplierId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span className="text-[13px]">
                  <span className="font-medium">{g.name}</span>
                  <span className="text-graphite">
                    {' '}
                    · {plural(g.lines.length, 'variant')} · {g.lines.reduce((n, l) => n + l.suggest, 0)} units · {formatMoney(g.lines.reduce((n, l) => n + l.suggest * l.cost, 0))}
                  </span>
                </span>
                <form action={draftFromSuggestions.bind(null, supplierId)}>
                  <button type="submit" className="btn btn-secondary btn-sm">
                    Draft purchase order
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section className="card min-w-0" aria-label="Variants">
        <Tabs items={TABS.map((t) => ({ href: link({ filter: t.id === 'all' ? undefined : t.id, page: 1 }), label: t.label, count: t.id === 'settings' ? undefined : counts[t.id], current: t.id === tab }))} />
        <form role="search" className="flex flex-wrap items-center gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
          {tab !== 'all' ? <input type="hidden" name="filter" value={tab} /> : null}
          <div className="relative max-w-[380px] flex-[1_1_200px] max-md:max-w-none">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="inv-q" className="sr-only">
              Search inventory
            </label>
            <input id="inv-q" name="q" type="search" defaultValue={q} placeholder="Product, colour, size or SKU" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">
            Search
          </button>
        </form>
        {shown.length ? (
          <>
          {/* Phones: one card per variant, with its stock and Adjust on the right. */}
          <ul className="md:hidden">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link href={`/admin/products/${r.productId}`} className="truncate text-[14px] font-medium">
                      {r.product}
                    </Link>
                    <span className="flex min-w-0 items-center gap-2 text-[12px] text-graphite">
                      <Swatch hex={r.colourHex} size={9} />
                      <span className="truncate">
                        {r.colour} · {r.size} · <span className="tabular">{r.sku}</span>
                        {r.productStatus !== 'active' ? <span className="capitalize"> · {r.productStatus}</span> : null}
                      </span>
                    </span>
                  </div>
                  {tab === 'settings' ? null : (
                    <div className="shrink-0">
                      <StockAdjust variantId={r.id} stock={r.stock} reorderPoint={r.reorderPoint} label={`${r.product}, ${r.colour} ${r.size}`} />
                    </div>
                  )}
                </div>
                {tab === 'settings' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[12px] text-graphite">{r.supplier ?? 'No supplier'}</span>
                    <ReorderSettings variantId={r.id} reorderPoint={r.reorderPoint} reorderQty={r.reorderQty} />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] text-graphite">
                    {r.stock <= 0 ? <Chip tone="critical">Sold out</Chip> : r.stock <= r.reorderPoint ? <Chip tone="attention">Low</Chip> : <Chip tone="neutral">In stock</Chip>}
                    {r.waiting ? <Chip tone="outline">{r.waiting} waiting</Chip> : null}
                    <span className="tabular">
                      {r.sold} sold in 30 days
                      {r.cover != null ? ` · lasts ${cover(r).toLowerCase()}` : ''}
                      {r.incoming ? ` · ${r.incoming} on order` : ''}
                    </span>
                    {tab === 'reorder' ? (
                      <span className="w-full text-ink">
                        Suggest ordering <span className="tabular font-medium">{r.suggest}</span>
                        {r.reason ? <span className="text-graphite"> · {r.reason}</span> : null}
                      </span>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Variant</th>
                  {tab === 'settings' ? (
                    <>
                      <th scope="col">Supplier</th>
                      <th scope="col" className="num">
                        Reorder at / quantity
                      </th>
                    </>
                  ) : (
                    <>
                      <th scope="col">State</th>
                      <th scope="col" className="num">
                        Sold · 30d
                      </th>
                      <th scope="col" className="num">
                        Cover
                      </th>
                      <th scope="col" className="num">
                        On order
                      </th>
                      {tab === 'reorder' ? (
                        <th scope="col" className="num">
                          Suggest
                        </th>
                      ) : null}
                      <th scope="col" className="num">
                        In stock
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/products/${r.productId}`} className="font-medium hover:underline hover:underline-offset-4">
                        {r.product}
                      </Link>
                      <span className="mt-0.5 flex items-center gap-2 text-[12px] text-graphite">
                        <Swatch hex={r.colourHex} size={9} />
                        {r.colour} · {r.size} · <span className="tabular">{r.sku}</span>
                        {r.productStatus !== 'active' ? <span className="capitalize">· {r.productStatus}</span> : null}
                      </span>
                    </td>
                    {tab === 'settings' ? (
                      <>
                        <td className="text-graphite">{r.supplier ?? '—'}</td>
                        <td className="num">
                          <ReorderSettings variantId={r.id} reorderPoint={r.reorderPoint} reorderQty={r.reorderQty} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <span className="flex flex-wrap gap-1.5">
                            {r.stock <= 0 ? <Chip tone="critical">Sold out</Chip> : r.stock <= r.reorderPoint ? <Chip tone="attention">Low</Chip> : <Chip tone="neutral">In stock</Chip>}
                            {r.waiting ? <Chip tone="outline">{r.waiting} waiting</Chip> : null}
                          </span>
                          {tab === 'reorder' && r.reason ? <span className="mt-1 block text-[12px] text-graphite">{r.reason}</span> : null}
                        </td>
                        <td className="num">{r.sold}</td>
                        <td className="num whitespace-nowrap">{cover(r)}</td>
                        <td className="num">{r.incoming || '—'}</td>
                        {tab === 'reorder' ? <td className="num font-medium">{r.suggest}</td> : null}
                        <td className="num">
                          <StockAdjust variantId={r.id} stock={r.stock} reorderPoint={r.reorderPoint} label={`${r.product}, ${r.colour} ${r.size}`} />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <Empty>
            {q
              ? 'No variants match.'
              : tab === 'reorder'
                ? 'Nothing needs reordering. Stock covers each supplier’s lead time.'
                : tab === 'waiting'
                  ? 'Nobody is waiting on a restock.'
                  : 'Nothing here. Stock levels are healthy.'}
          </Empty>
        )}
        <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
      </section>
    </>
  );
}
