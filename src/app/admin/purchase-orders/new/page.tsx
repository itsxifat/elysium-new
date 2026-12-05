import Link from 'next/link';
import { NewPurchaseOrder } from '@/components/admin/InventoryControls';
import { Card, PageHeader } from '@/components/admin/ui';
import { Breadcrumbs } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

export const metadata = { title: 'New purchase order' };

export default async function NewPurchaseOrderPage() {
  await requireAdmin();
  const [suppliers, variants] = await Promise.all([
    db.supplier.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, leadTimeDays: true } }),
    db.variant.findMany({
      where: { product: { status: { not: 'archived' } } },
      orderBy: [{ product: { name: 'asc' } }, { position: 'asc' }],
      select: { id: true, colour: true, colourHex: true, size: true, sku: true, stock: true, product: { select: { name: true, cost: true, supplierId: true } } },
    }),
  ]);
  return (
    <>
      <div className="flex flex-col gap-4">
        <Breadcrumbs items={[{ label: 'Purchase orders', href: '/admin/purchase-orders' }, { label: 'New' }]} />
        <PageHeader title="New purchase order" note="Saved as a draft. Mark it as ordered once you’ve sent it to the supplier." />
      </div>
      <Card>
        {suppliers.length ? (
          <NewPurchaseOrder
            suppliers={suppliers}
            variants={variants.map((v) => ({
              id: v.id,
              label: `${v.product.name} · ${v.colour}, ${v.size}`,
              sku: v.sku,
              colourHex: v.colourHex,
              cost: v.product.cost ?? 0,
              supplierId: v.product.supplierId,
              stock: v.stock,
            }))}
          />
        ) : (
          <p className="text-[13px] text-graphite">
            Add a supplier first.{' '}
            <Link href="/admin/suppliers" className="underline underline-offset-4">
              Suppliers
            </Link>
          </p>
        )}
      </Card>
    </>
  );
}
