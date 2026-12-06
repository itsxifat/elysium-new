import type { Prisma } from '@prisma/client';
import Link from 'next/link';
import { Empty, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { SearchIcon } from '@/components/icons';
import { Breadcrumbs, Swatch } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { MOVEMENT_LABELS, type MovementReason } from '@/lib/inventory';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Stock ledger' };

const PER_PAGE = 50;
const dt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' });
const TABS: { id: 'all' | MovementReason; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sale', label: 'Sales' },
  { id: 'receive', label: 'Received' },
  { id: 'return', label: 'Returns' },
  { id: 'cancel', label: 'Cancellations' },
  { id: 'count', label: 'Counts' },
  { id: 'damage', label: 'Damage' },
  { id: 'adjustment', label: 'Corrections' },
];

type Props = { searchParams: Promise<{ reason?: string; q?: string; page?: string }> };

export default async function MovementsPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const reason = TABS.find((t) => t.id === sp.reason)?.id ?? 'all';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));
  const search: Prisma.StockMovementWhereInput = q
    ? {
        OR: [
          { reference: { contains: q, mode: 'insensitive' } },
          { variant: { sku: { contains: q, mode: 'insensitive' } } },
          { variant: { product: { name: { contains: q, mode: 'insensitive' } } } },
        ],
      }
    : {};
  const where: Prisma.StockMovementWhereInput = { AND: [search, reason === 'all' ? {} : { reason }] };

  const [moves, total, byReason] = await Promise.all([
    db.stockMovement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { variant: { select: { colour: true, colourHex: true, size: true, sku: true, product: { select: { id: true, name: true } } } } },
    }),
    db.stockMovement.count({ where }),
    db.stockMovement.groupBy({ by: ['reason'], where: search, _count: { _all: true } }),
  ]);
  const counts: Record<string, number> = Object.fromEntries(byReason.map((r) => [r.reason, r._count._all]));
  counts.all = byReason.reduce((n, r) => n + r._count._all, 0);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { reason: reason === 'all' ? undefined : reason, q: q || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/inventory/movements${s ? `?${s}` : ''}`;
  };
  const refLink = (ref: string) =>
    /^EL-\d+$/.test(ref) ? `/admin/orders/${ref}` : /^PO-\d+$/.test(ref) ? `/admin/purchase-orders/${ref}` : null;

  return (
    <>
      <div className="flex flex-col gap-4">
        <Breadcrumbs items={[{ label: 'Inventory', href: '/admin/inventory' }, { label: 'Stock ledger' }]} />
        <PageHeader title="Stock ledger" note="Every change to stock, newest first. The balance column shows stock after each movement." />
      </div>
      <section className="card min-w-0" aria-label="Stock movements">
        <Tabs items={TABS.map((t) => ({ href: link({ reason: t.id === 'all' ? undefined : t.id, page: 1 }), label: t.label, count: counts[t.id] ?? 0, current: t.id === reason }))} />
        <form role="search" className="flex flex-wrap items-center gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
          {reason !== 'all' ? <input type="hidden" name="reason" value={reason} /> : null}
          <div className="relative max-w-[380px] flex-[1_1_200px] max-md:max-w-none">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="mv-q" className="sr-only">
              Search the ledger
            </label>
            <input id="mv-q" name="q" type="search" defaultValue={q} placeholder="Product, SKU, order or PO number" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">
            Search
          </button>
        </form>
        {moves.length ? (
          <>
          <ul className="md:hidden">
            {moves.map((m) => {
              const href = refLink(m.reference);
              return (
                <li key={m.id} className="flex flex-col gap-1 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/admin/products/${m.variant.product.id}`} className="min-w-0 text-[14px] font-medium">
                      {m.variant.product.name}
                    </Link>
                    <span className={cn('tabular shrink-0 text-[15px] font-medium', m.change < 0 ? 'text-body' : 'text-positive')}>
                      {m.change > 0 ? '+' : '−'}
                      {Math.abs(m.change)}
                    </span>
                  </div>
                  <span className="flex items-center gap-2 text-[12px] text-graphite">
                    <Swatch hex={m.variant.colourHex} size={9} />
                    {m.variant.colour} · {m.variant.size} · <span className="text-ink">{MOVEMENT_LABELS[m.reason as MovementReason] ?? m.reason}</span>
                  </span>
                  {m.note ? <span className="text-[12px] text-graphite">{m.note}</span> : null}
                  <span className="tabular flex flex-wrap items-center gap-x-1.5 text-[12px] text-graphite">
                    {dt.format(m.createdAt)} · {m.balanceAfter} left
                    {m.reference ? (
                      <>
                        {' · '}
                        {href ? (
                          <Link href={href} className="inline-flex min-h-8 items-center text-ink underline underline-offset-2">
                            {m.reference}
                          </Link>
                        ) : (
                          m.reference
                        )}
                      </>
                    ) : null}
                    {m.author ? ` · ${m.author}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Variant</th>
                  <th scope="col">Reason</th>
                  <th scope="col" className="num">
                    Change
                  </th>
                  <th scope="col" className="num">
                    Balance
                  </th>
                  <th scope="col">Reference</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => {
                  const href = refLink(m.reference);
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap text-graphite">{dt.format(m.createdAt)}</td>
                      <td>
                        <Link href={`/admin/products/${m.variant.product.id}`} className="hover:underline hover:underline-offset-4">
                          {m.variant.product.name}
                        </Link>
                        <span className="mt-0.5 flex items-center gap-2 text-[12px] text-graphite">
                          <Swatch hex={m.variant.colourHex} size={9} />
                          {m.variant.colour} · {m.variant.size}
                        </span>
                      </td>
                      <td>
                        {MOVEMENT_LABELS[m.reason as MovementReason] ?? m.reason}
                        {m.note ? <span className="block max-w-[28ch] truncate text-[12px] text-graphite">{m.note}</span> : null}
                      </td>
                      <td className={cn('num font-medium', m.change < 0 ? 'text-body' : 'text-positive')}>
                        {m.change > 0 ? '+' : '−'}
                        {Math.abs(m.change)}
                      </td>
                      <td className="num">{m.balanceAfter}</td>
                      <td>
                        {href ? (
                          <Link href={href} className="tabular underline underline-offset-2">
                            {m.reference}
                          </Link>
                        ) : (
                          <span className="text-graphite">{m.reference || '—'}</span>
                        )}
                      </td>
                      <td className="text-graphite">{m.author}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <Empty>No stock movements match.</Empty>
        )}
        <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
      </section>
    </>
  );
}
