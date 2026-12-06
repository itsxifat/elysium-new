import Link from 'next/link';
import { Empty, Kpi, PageHeader, Tabs } from '@/components/admin/ui';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { PO_STATUS } from '@/lib/order-status';
import { formatDate, plural } from '@/lib/utils';

export const metadata = { title: 'Purchase orders' };

const TABS = [
  { id: 'open', label: 'Open', statuses: ['draft', 'ordered', 'partial'] },
  { id: 'received', label: 'Received', statuses: ['received'] },
  { id: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
  { id: 'all', label: 'All', statuses: ['draft', 'ordered', 'partial', 'received', 'cancelled'] },
] as const;

type Props = { searchParams: Promise<{ status?: string }> };

export default async function PurchaseOrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const { status } = await searchParams;
  const tab = TABS.find((t) => t.id === status) ?? TABS[0];
  const [orders, byStatus] = await Promise.all([
    db.purchaseOrder.findMany({
      where: { status: { in: [...tab.statuses] } },
      orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
      take: 200,
      include: { supplier: { select: { name: true } }, lines: { select: { quantity: true, received: true, unitCost: true } } },
    }),
    db.purchaseOrder.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
  const count = (statuses: readonly string[]) => byStatus.filter((s) => statuses.includes(s.status)).reduce((n, s) => n + s._count._all, 0);
  const now = Date.now();
  const late = orders.filter((o) => ['ordered', 'partial'].includes(o.status) && o.expectedAt && o.expectedAt.getTime() < now).length;
  const openValue = orders
    .filter((o) => ['ordered', 'partial'].includes(o.status))
    .reduce((s, o) => s + o.lines.reduce((n, l) => n + (l.quantity - l.received) * l.unitCost, 0), 0);

  return (
    <>
      <PageHeader
        title="Purchase orders"
        note="Stock ordered from suppliers. Receiving a purchase order books the goods into stock and the ledger."
        actions={
          <Link href="/admin/purchase-orders/new" className="btn btn-primary h-10 text-[12px]">
            New purchase order
          </Link>
        }
      />
      {tab.id === 'open' ? (
        <section aria-label="Open orders summary" className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
          <Kpi label="Open purchase orders" value={String(orders.length)} hint={`${orders.filter((o) => o.status === 'draft').length} still drafts`} />
          <Kpi label="Value still to arrive" value={formatMoney(openValue)} hint="At cost" />
          <Kpi label="Overdue" value={String(late)} hint="Past their expected date" />
        </section>
      ) : null}
      <section className="card min-w-0" aria-label="Purchase orders">
        <Tabs items={TABS.map((t) => ({ href: t.id === 'open' ? '/admin/purchase-orders' : `/admin/purchase-orders?status=${t.id}`, label: t.label, count: count(t.statuses), current: t.id === tab.id }))} />
        {orders.length ? (
          <>
          <ul className="md:hidden">
            {orders.map((o) => {
              const units = o.lines.reduce((n, l) => n + l.quantity, 0);
              const received = o.lines.reduce((n, l) => n + l.received, 0);
              const isLate = ['ordered', 'partial'].includes(o.status) && o.expectedAt && o.expectedAt.getTime() < now;
              const st = PO_STATUS[o.status];
              return (
                <li key={o.id} className="relative flex flex-col gap-1.5 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/admin/purchase-orders/${o.number}`} className="text-[14px] font-medium after:absolute after:inset-0">
                      {o.number}
                    </Link>
                    <span className="tabular text-[14px] font-medium">{formatMoney(o.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0))}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 text-[12px] text-graphite">
                    <span className="truncate">{o.supplier.name}</span>
                    <span className="shrink-0">
                      {o.status === 'partial' ? `${received} of ${units}` : units} units
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[12px] text-graphite">
                    <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? o.status}</Chip>
                    {isLate ? <Chip tone="critical">Overdue</Chip> : null}
                    <span>{o.status === 'received' && o.receivedAt ? `Arrived ${formatDate(o.receivedAt)}` : o.expectedAt ? `Expected ${formatDate(o.expectedAt)}` : `Created ${formatDate(o.createdAt)}`}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Status</th>
                  <th scope="col">Expected</th>
                  <th scope="col" className="num">
                    Units
                  </th>
                  <th scope="col" className="num">
                    Value
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const units = o.lines.reduce((n, l) => n + l.quantity, 0);
                  const received = o.lines.reduce((n, l) => n + l.received, 0);
                  const isLate = ['ordered', 'partial'].includes(o.status) && o.expectedAt && o.expectedAt.getTime() < now;
                  const st = PO_STATUS[o.status];
                  return (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/admin/purchase-orders/${o.number}`} className="font-medium hover:underline hover:underline-offset-4">
                          {o.number}
                        </Link>
                        <span className="block text-[12px] text-graphite">
                          {plural(o.lines.length, 'line')} · created {formatDate(o.createdAt)}
                        </span>
                      </td>
                      <td>{o.supplier.name}</td>
                      <td>
                        <span className="flex flex-wrap gap-1.5">
                          <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? o.status}</Chip>
                          {isLate ? <Chip tone="critical">Overdue</Chip> : null}
                        </span>
                      </td>
                      <td className="text-graphite">{o.status === 'received' && o.receivedAt ? `Arrived ${formatDate(o.receivedAt)}` : o.expectedAt ? formatDate(o.expectedAt) : '—'}</td>
                      <td className="num">{o.status === 'partial' ? `${received} of ${units}` : units}</td>
                      <td className="num">{formatMoney(o.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <Empty>{tab.id === 'open' ? 'No open purchase orders. Draft one from Inventory › Reorder, or start a new one.' : 'Nothing here yet.'}</Empty>
        )}
      </section>
    </>
  );
}
