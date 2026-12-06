import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card, PageHeader } from '@/components/admin/ui';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile } from '@/lib/bd';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { ORDER_STATUS, PRODUCT_STATUS } from '@/lib/order-status';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Search' };

type Props = { searchParams: Promise<{ q?: string }> };

export default async function AdminSearch({ searchParams }: Props) {
  await requireAdmin();
  const q = ((await searchParams).q ?? '').trim().slice(0, 80);
  if (!q) redirect('/admin');
  // An exact order number goes straight to the order.
  const exact = q.toUpperCase().match(/^(EL-)?(\d{4,10})$/);
  if (exact) {
    const o = await db.order.findUnique({ where: { number: `EL-${exact[2]}` }, select: { number: true } });
    if (o) redirect(`/admin/orders/${o.number}`);
  }
  const ci = { contains: q, mode: 'insensitive' as const };
  // Mobile numbers are stored as +8801XXXXXXXXX: search on the digits after the leading 0.
  const digits = q.replace(/\D/g, '').replace(/^(?:88)?0/, '');
  const phone = digits.length >= 5 ? [{ phone: { contains: digits } }] : [];
  const [orders, products, customers] = await Promise.all([
    db.order.findMany({
      where: { OR: [{ number: ci }, { email: ci }, { shipName: ci }, { trackingNumber: ci }, ...(digits.length >= 5 ? [{ shipPhone: { contains: digits } }] : [])] },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, number: true, shipName: true, total: true, status: true, createdAt: true },
    }),
    db.product.findMany({
      where: { OR: [{ name: ci }, { sku: ci }, { tags: ci }, { variants: { some: { sku: ci } } }] },
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: { id: true, name: true, sku: true, status: true, price: true },
    }),
    db.contact.findMany({
      where: { OR: [{ name: ci }, { email: ci }, ...phone] },
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: { id: true, name: true, email: true, phone: true, createdAt: true },
    }),
  ]);
  const none = !orders.length && !products.length && !customers.length;

  return (
    <>
      <PageHeader title={`Results for “${q}”`} note={none ? 'Nothing matched. Try an order number, a product name or SKU, or a customer’s email or mobile number.' : undefined} />
      {orders.length ? (
        <Card
          title="Orders"
          pad={false}
          action={
            <Link href={`/admin/orders?q=${encodeURIComponent(q)}`} className="text-[12px] underline underline-offset-4">
              All matching orders
            </Link>
          }
        >
          <ul>
            {orders.map((o) => (
              <li key={o.id} className="border-b border-hairline last:border-b-0">
                <Link href={`/admin/orders/${o.number}`} className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-6 py-3 hover:bg-faint max-md:flex-nowrap max-md:items-start max-md:px-[18px]">
                  <span className="flex min-w-0 items-center gap-3 text-[13px] max-md:flex-col max-md:items-start max-md:gap-0.5">
                    <span className="font-medium">{o.number}</span>
                    <span>{o.shipName}</span>
                    <span className="text-graphite">{formatDate(o.createdAt)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 max-md:flex-col-reverse max-md:items-end max-md:gap-1.5">
                    <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                    <span className="tabular text-[13px]">{formatMoney(o.total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {products.length ? (
        <Card title="Products" pad={false}>
          <ul>
            {products.map((p) => (
              <li key={p.id} className="border-b border-hairline last:border-b-0">
                <Link href={`/admin/products/${p.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-6 py-3 hover:bg-faint max-md:flex-nowrap max-md:items-start max-md:px-[18px]">
                  <span className="flex min-w-0 items-center gap-3 text-[13px] max-md:flex-col max-md:items-start max-md:gap-0.5">
                    <span className="font-medium">{p.name}</span>
                    <span className="tabular text-graphite">{p.sku}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 max-md:flex-col-reverse max-md:items-end max-md:gap-1.5">
                    <Chip tone={PRODUCT_STATUS[p.status]?.tone ?? 'neutral'}>{PRODUCT_STATUS[p.status]?.label ?? p.status}</Chip>
                    <span className="tabular text-[13px]">{formatMoney(p.price)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {customers.length ? (
        <Card title="Contacts" pad={false}>
          <ul>
            {customers.map((c) => (
              <li key={c.id} className="border-b border-hairline last:border-b-0">
                <Link href={`/admin/customers/${c.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-6 py-3 hover:bg-faint max-md:flex-nowrap max-md:items-start max-md:px-[18px]">
                  <span className="flex min-w-0 items-center gap-3 text-[13px] max-md:flex-col max-md:items-start max-md:gap-0.5">
                    <span className="font-medium">{c.name || c.email}</span>
                    <span className="break-all text-graphite">{c.email}</span>
                    {c.phone ? <span className="tabular text-graphite">{formatBdMobile(c.phone)}</span> : null}
                  </span>
                  <span className="shrink-0 text-[12px] text-graphite">Since {formatDate(c.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
