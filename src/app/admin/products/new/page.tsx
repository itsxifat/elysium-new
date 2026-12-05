import { ProductEditor } from '@/components/admin/ProductEditor';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { siteUrl } from '@/lib/site';

export const metadata = { title: 'New product' };

export default async function NewProduct() {
  await requireAdmin();
  const [collections, suppliers] = await Promise.all([
    db.collection.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    db.supplier.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);
  return <ProductEditor collections={collections} suppliers={suppliers} siteHost={new URL(siteUrl()).host} />;
}
