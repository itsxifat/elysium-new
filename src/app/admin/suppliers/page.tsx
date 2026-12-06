import Link from 'next/link';
import { SupplierForm } from '@/components/admin/InventoryControls';
import { Card, PageHeader } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile } from '@/lib/bd';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { plural } from '@/lib/utils';

export const metadata = { title: 'Suppliers' };

type Props = { searchParams: Promise<{ edit?: string }> };

export default async function SuppliersPage({ searchParams }: Props) {
  await requireAdmin();
  const { edit } = await searchParams;
  const [suppliers, spend] = await Promise.all([
    db.supplier.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { products: { where: { status: { not: 'archived' } } } } },
        purchaseOrders: { where: { status: { in: ['ordered', 'partial'] } }, select: { id: true } },
      },
    }),
    db.$queryRaw<{ supplierId: string; value: number; orders: number; ontime: number; timed: number }[]>`
      SELECT po."supplierId", COALESCE(SUM(l."received" * l."unitCost"), 0)::float8 AS value, COUNT(DISTINCT po."id")::int AS orders,
             COUNT(DISTINCT po."id") FILTER (WHERE po."receivedAt" <= po."expectedAt" + interval '1 day')::int AS ontime,
             COUNT(DISTINCT po."id") FILTER (WHERE po."receivedAt" IS NOT NULL AND po."expectedAt" IS NOT NULL)::int AS timed
      FROM "PurchaseOrder" po JOIN "PurchaseOrderLine" l ON l."poId" = po."id"
      WHERE po."status" IN ('received', 'partial') AND po."createdAt" >= now() - interval '365 days'
      GROUP BY 1`,
  ]);
  const bySupplier = new Map(spend.map((s) => [s.supplierId, s]));

  return (
    <>
      <PageHeader title="Suppliers" note="Workshops and mills that make Elysium pieces. Lead times drive the reorder suggestions." />
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          {suppliers.map((s) => {
            const st = bySupplier.get(s.id);
            const editing = edit === s.id;
            return (
              <Card
                key={s.id}
                title={s.name}
                note={[s.contactName, s.phone ? formatBdMobile(s.phone) : '', s.email].filter(Boolean).join(' · ') || undefined}
                action={
                  <Link href={editing ? '/admin/suppliers' : `/admin/suppliers?edit=${s.id}`} className="btn btn-quiet btn-sm shrink-0" aria-label={`${editing ? 'Close' : 'Edit'} ${s.name}`}>
                    {editing ? 'Close' : 'Edit'}
                  </Link>
                }
              >
                {editing ? (
                  <SupplierForm
                    supplierId={s.id}
                    supplier={{ name: s.name, contactName: s.contactName, email: s.email, phone: s.phone, address: s.address, leadTimeDays: s.leadTimeDays, notes: s.notes }}
                  />
                ) : (
                  <>
                    <dl className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-4 text-[13px]">
                      {[
                        ['Lead time', `${s.leadTimeDays} days`],
                        ['Products', String(s._count.products)],
                        ['Open orders', String(s.purchaseOrders.length)],
                        ['Received, 12 months', st ? formatMoney(Math.round(st.value)) : '—'],
                        ['On time', st && st.timed ? `${Math.round((st.ontime / st.timed) * 100)}% of ${plural(st.timed, 'order')}` : '—'],
                      ].map(([k, v]) => (
                        <div key={k} className="flex flex-col gap-1">
                          <dt className="text-[12px] text-graphite">{k}</dt>
                          <dd className="tabular">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {s.address || s.notes ? (
                      <p className="mt-4 border-t border-hairline pt-4 text-[12px] leading-relaxed text-graphite">{[s.address, s.notes].filter(Boolean).join(' · ')}</p>
                    ) : null}
                  </>
                )}
              </Card>
            );
          })}
          {!suppliers.length ? (
            <Card>
              <p className="py-6 text-center text-[13px] text-graphite">No suppliers yet. Add the first one.</p>
            </Card>
          ) : null}
        </div>
        <Card title="Add a supplier" className="flex-[1_1_320px]">
          <SupplierForm supplierId={null} />
        </Card>
      </div>
    </>
  );
}
