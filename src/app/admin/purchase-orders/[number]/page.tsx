import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DraftLines, PoStatusActions, ReceiveLines } from '@/components/admin/InventoryControls';
import { Card } from '@/components/admin/ui';
import { Breadcrumbs, Chip, Swatch } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile } from '@/lib/bd';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { PO_STATUS } from '@/lib/order-status';
import { formatDate } from '@/lib/utils';

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await params).number };
}

export default async function PurchaseOrderPage({ params }: Props) {
  await requireAdmin();
  const { number } = await params;
  if (!/^PO-\d{1,10}$/.test(number)) notFound();
  const po = await db.purchaseOrder.findUnique({
    where: { number },
    include: {
      supplier: true,
      lines: {
        orderBy: { id: 'asc' },
        include: { variant: { select: { colour: true, colourHex: true, size: true, sku: true, stock: true, product: { select: { id: true, name: true } } } } },
      },
    },
  });
  if (!po) notFound();
  const lines = po.lines.map((l) => ({
    id: l.id,
    label: `${l.variant.product.name} · ${l.variant.colour}, ${l.variant.size}`,
    sku: l.variant.sku,
    colourHex: l.variant.colourHex,
    quantity: l.quantity,
    received: l.received,
    unitCost: l.unitCost,
  }));
  const units = po.lines.reduce((n, l) => n + l.quantity, 0);
  const received = po.lines.reduce((n, l) => n + l.received, 0);
  const value = po.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);
  const st = PO_STATUS[po.status];
  const late = ['ordered', 'partial'].includes(po.status) && po.expectedAt && po.expectedAt.getTime() < Date.now();

  return (
    <>
      <div className="flex flex-col gap-4">
        <Breadcrumbs items={[{ label: 'Purchase orders', href: '/admin/purchase-orders' }, { label: po.number }]} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[26px] leading-[1.1] tracking-[-0.02em]">{po.number}</h1>
              <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? po.status}</Chip>
              {late ? <Chip tone="critical">Overdue</Chip> : null}
            </div>
            <span className="text-[13px] text-graphite">
              {po.supplier.name} · {units} units · {formatMoney(value)} at cost
              {po.status === 'partial' || (po.status === 'received' && received < units) ? ` · ${received} of ${units} received` : ''}
            </span>
          </div>
          <PoStatusActions poId={po.id} status={po.status} outstanding={units - received} />
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          {po.status === 'draft' ? (
            <Card title="Items" note="Edit quantities and costs, then mark as ordered." pad={false}>
              <DraftLines poId={po.id} lines={lines} />
            </Card>
          ) : po.status === 'ordered' || po.status === 'partial' ? (
            <Card title="Receive goods" note="Count what arrived and book it in. Part deliveries are fine." pad={false}>
              <ReceiveLines poId={po.id} lines={lines} />
            </Card>
          ) : (
            <Card title="Items" pad={false}>
              <div className="overflow-x-auto">
                <table className="table rtable">
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col" className="num">
                        Ordered
                      </th>
                      <th scope="col" className="num">
                        Received
                      </th>
                      <th scope="col" className="num">
                        Unit cost
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {po.lines.map((l) => (
                      <tr key={l.id}>
                        <td>
                          <Link href={`/admin/products/${l.variant.product.id}`} className="flex items-center gap-2 hover:underline hover:underline-offset-4">
                            <Swatch hex={l.variant.colourHex} />
                            {l.variant.product.name} · {l.variant.colour}, {l.variant.size}
                          </Link>
                          <span className="tabular text-[12px] text-graphite">{l.variant.sku}</span>
                        </td>
                        <td className="num" data-label="Ordered">
                          {l.quantity}
                        </td>
                        <td className="num" data-label="Received">
                          {l.received}
                        </td>
                        <td className="num" data-label="Unit cost">
                          {formatMoney(l.unitCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {po.status === 'partial' || po.status === 'received' ? (
            <p className="text-[12px] text-graphite">
              Receipts are in the{' '}
              <Link href={`/admin/inventory/movements?q=${po.number}`} className="underline underline-offset-2">
                stock ledger
              </Link>{' '}
              under {po.number}.
            </p>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Card title="Supplier">
            <div className="flex flex-col gap-1.5 text-[13px]">
              <span className="font-medium">{po.supplier.name}</span>
              {po.supplier.contactName ? <span>{po.supplier.contactName}</span> : null}
              {po.supplier.phone ? (
                <a href={`tel:${po.supplier.phone}`} className="tabular text-graphite hover:text-ink">
                  {formatBdMobile(po.supplier.phone)}
                </a>
              ) : null}
              {po.supplier.email ? (
                <a href={`mailto:${po.supplier.email}`} className="break-all text-graphite hover:text-ink">
                  {po.supplier.email}
                </a>
              ) : null}
              {po.supplier.address ? <span className="text-[12px] text-graphite">{po.supplier.address}</span> : null}
              <span className="text-[12px] text-graphite">Usual lead time {po.supplier.leadTimeDays} days</span>
            </div>
          </Card>
          <Card title="Dates">
            <dl className="flex flex-col gap-2.5 text-[13px]">
              {[
                ['Created', `${formatDate(po.createdAt)}${po.author ? ` by ${po.author}` : ''}`],
                ['Ordered', po.orderedAt ? formatDate(po.orderedAt) : '—'],
                ['Expected', po.expectedAt ? formatDate(po.expectedAt) : '—'],
                ['Received', po.receivedAt ? formatDate(po.receivedAt) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-graphite">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {po.note ? <p className="mt-4 rounded-control bg-bone p-3 text-[13px] leading-relaxed">{po.note}</p> : null}
          </Card>
        </div>
      </div>
    </>
  );
}
