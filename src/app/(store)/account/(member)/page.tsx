import Link from 'next/link';
import { OrderCard } from '@/components/store/OrderCard';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItemImages } from '@/lib/order-images';
import { plural } from '@/lib/utils';

export const metadata = { title: 'Your account' };

export default async function AccountOverview() {
  const user = await requireUser('/account');
  const [orders, orderCount, address, reviewCount] = await Promise.all([
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 3,
      include: { items: { select: { id: true, name: true, colour: true, colourHex: true, productId: true, productSlug: true, quantity: true } }, returns: { select: { status: true } } },
    }),
    db.order.count({ where: { userId: user.id } }),
    db.address.findFirst({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }),
    db.review.count({ where: { userId: user.id } }),
  ]);
  const images = await orderItemImages(orders.flatMap((o) => o.items));

  return (
    <div className="flex flex-col gap-10 md:gap-14">
      <section aria-labelledby="orders-title" className="flex flex-col gap-4">
        <div className="mb-2 flex items-baseline justify-between">
          <h1 id="orders-title" className="text-[22px] tracking-[-0.02em]">
            Recent orders
          </h1>
          {orderCount > 3 ? (
            <Link href="/account/orders" className="link">
              All {orderCount} orders
            </Link>
          ) : (
            <span className="text-[13px] text-graphite">{plural(orderCount, 'order')}</span>
          )}
        </div>
        {orders.length ? (
          orders.map((o) => <OrderCard key={o.id} order={{ ...o, items: o.items.map((it) => ({ ...it, image: images.get(it.id) ?? null })) }} />)
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-card bg-bone p-6 md:p-8">
            <p className="text-[15px]">You haven’t placed an order yet.</p>
            <Link href="/shop/new" className="btn btn-primary">
              Discover new arrivals
            </Link>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Panel title="Default address" href="/account/addresses" cta={address ? 'Manage addresses' : 'Add an address'}>
          {address ? (
            <>
              {address.name}
              <br />
              {address.line1}
              {address.line2 ? `, ${address.line2}` : ''}
              <br />
              {address.city}, {address.region} {address.postcode}
            </>
          ) : (
            'Save an address for one-step checkout.'
          )}
        </Panel>
        <Panel title="Details" href="/account/details" cta="Edit details">
          {user.name}
          <br />
          {user.email}
          <br />
          {user.newsletter ? 'Subscribed to the Elysium list' : 'Not subscribed to emails'}
        </Panel>
        <Panel title="Your reviews" href="/account/reviews" cta="See your reviews">
          {reviewCount ? `You’ve written ${plural(reviewCount, 'review')}. Thank you.` : 'Reviewed a piece? It helps others choose the right size.'}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, href, cta, children }: { title: string; href: string; cta: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-card bg-bone p-5 md:p-6">
      <div className="flex flex-col gap-2.5">
        <h2 className="text-[13px] font-medium tracking-normal">{title}</h2>
        <p className="text-[13px] leading-relaxed break-words text-body">{children}</p>
      </div>
      <Link href={href} className="link self-start">
        {cta}
      </Link>
    </section>
  );
}
