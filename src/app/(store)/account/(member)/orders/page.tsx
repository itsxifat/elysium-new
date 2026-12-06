import Link from 'next/link';
import { OrderCard } from '@/components/store/OrderCard';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItemImages } from '@/lib/order-images';
import { plural } from '@/lib/utils';

export const metadata = { title: 'Orders & returns' };

export default async function OrdersPage() {
  const user = await requireUser('/account/orders');
  const orders = await db.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { items: { select: { id: true, name: true, colour: true, colourHex: true, productId: true, productSlug: true, quantity: true } }, returns: { select: { status: true } } },
  });
  const images = await orderItemImages(orders.flatMap((o) => o.items));
  return (
    <section aria-labelledby="orders-title" className="flex flex-col gap-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h1 id="orders-title" className="text-[22px] tracking-[-0.02em]">
          Orders &amp; returns
        </h1>
        <span className="text-[13px] text-graphite">{plural(orders.length, 'order')}</span>
      </div>
      {orders.length ? (
        orders.map((o) => <OrderCard key={o.id} order={{ ...o, items: o.items.map((it) => ({ ...it, image: images.get(it.id) ?? null })) }} />)
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-card bg-bone p-6 md:p-8">
          <p className="text-[15px]">No orders yet.</p>
          <Link href="/shop/new" className="btn btn-primary">
            Discover new arrivals
          </Link>
        </div>
      )}
    </section>
  );
}
