import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from '@/components/icons';
import { OrderProgress } from '@/components/store/OrderProgress';
import { ReturnForm } from '@/components/store/ReturnForm';
import { Chip, ProductImage } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItemImages } from '@/lib/order-images';
import { formatMoney } from '@/lib/money';
import { RETURN_STATUS } from '@/lib/order-status';
import { SHIPPING_METHODS } from '@/lib/pricing';
import { getSettings } from '@/lib/settings';
import { formatBdMobile } from '@/lib/bd';
import { addDays, deliveryWindow, formatDate, formatWindow } from '@/lib/utils';

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: `Order ${(await params).number}` };
}

export default async function OrderDetailPage({ params }: Props) {
  const { number } = await params;
  const user = await requireUser(`/account/orders/${number}`);
  const order = await db.order.findFirst({
    where: { number, userId: user.id },
    include: { items: true, returns: { orderBy: { createdAt: 'desc' } } },
  });
  if (!order) notFound();
  const [settings, images] = await Promise.all([getSettings(), orderItemImages(order.items)]);

  const eta = formatWindow(deliveryWindow(order.shippingMethod, order.deliveryZone, order.createdAt));
  const closesAt = order.deliveredAt ? addDays(order.deliveredAt, settings.returnWindowDays) : null;
  const canReturn = order.status === 'delivered' && closesAt && closesAt > new Date();

  const inReturn = new Map<string, number>();
  for (const r of order.returns) {
    if (r.status === 'rejected') continue;
    for (const it of JSON.parse(r.items) as { orderItemId: string; quantity: number }[]) {
      inReturn.set(it.orderItemId, (inReturn.get(it.orderItemId) ?? 0) + it.quantity);
    }
  }
  const nameOf = new Map(order.items.map((i) => [i.id, i.name]));

  return (
    <div className="flex flex-col gap-9 md:gap-12">
      <div className="flex flex-col gap-3 md:gap-4">
        <Link href="/account/orders" className="link-u inline-flex min-h-8 items-center gap-2.5 self-start text-[13px] font-medium">
          <ArrowLeft />
          All orders
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-[22px] tracking-[-0.02em]">Order {order.number}</h1>
          <span className="text-[13px] text-graphite">Placed {formatDate(order.createdAt)}</span>
        </div>
      </div>

      <section aria-label="Order progress" className="rounded-card bg-bone p-5 md:p-6">
        <OrderProgress
          status={order.status}
          createdAt={order.createdAt}
          fulfilledAt={order.fulfilledAt}
          deliveredAt={order.deliveredAt}
          eta={eta}
          trackingNumber={order.trackingNumber}
        />
      </section>

      <section aria-labelledby="items-title">
        <h2 id="items-title" className="mb-4 text-[15px] tracking-normal">
          Items
        </h2>
        <ul className="border-t border-hairline">
          {order.items.map((it) => (
            <li key={it.id} className="flex gap-4 border-b border-hairline py-5 md:gap-5">
              <ProductImage src={images.get(it.id) ?? null} alt="" tone={it.colourHex} sizes="72px" className="aspect-[3/4] w-[72px] shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="flex flex-col gap-1 text-[13px]">
                  {it.productSlug ? (
                    <Link href={`/products/${it.productSlug}`} className="link-u text-[14px] font-medium">
                      {it.name}
                    </Link>
                  ) : (
                    <span className="text-[14px] font-medium">{it.name}</span>
                  )}
                  <span className="text-graphite">
                    {it.colour} · {it.size} · Qty {it.quantity}
                  </span>
                  {inReturn.get(it.id) ? <span className="text-graphite">{inReturn.get(it.id)} in a return</span> : null}
                </div>
                <div className="flex flex-col items-end gap-2 max-sm:w-full max-sm:flex-row-reverse max-sm:items-center max-sm:justify-between">
                  <span className="tabular text-[14px]">{formatMoney(it.price * it.quantity)}</span>
                  {order.status === 'delivered' && it.productSlug ? (
                    <Link href={`/products/${it.productSlug}/review`} className="text-[12px] underline underline-offset-4">
                      Write a review
                    </Link>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {order.returns.length ? (
        <section aria-labelledby="returns-title" className="flex flex-col gap-3">
          <h2 id="returns-title" className="text-[15px] tracking-normal">
            Returns
          </h2>
          {order.returns.map((r) => {
            const s = RETURN_STATUS[r.status] ?? { label: r.status, tone: 'neutral' as const };
            const items = JSON.parse(r.items) as { orderItemId: string; quantity: number }[];
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-control bg-bone p-5 text-[13px]">
                <div className="flex flex-col gap-1">
                  <span className="font-medium">{items.map((i) => `${nameOf.get(i.orderItemId) ?? 'Item'} × ${i.quantity}`).join(', ')}</span>
                  <span className="text-graphite">
                    {r.reason} · requested {formatDate(r.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="tabular">{formatMoney(r.refundAmount)}</span>
                  <Chip tone={s.tone}>{s.label}</Chip>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {canReturn ? (
        <ReturnForm
          orderId={order.id}
          closes={formatDate(closesAt!)}
          items={order.items.map((it) => ({
            id: it.id,
            name: it.name,
            colour: it.colour,
            size: it.size,
            price: it.price,
            available: Math.max(0, it.quantity - (inReturn.get(it.id) ?? 0)),
          }))}
        />
      ) : order.status === 'delivered' && closesAt ? (
        <p className="text-[13px] text-graphite">The return window for this order closed on {formatDate(closesAt)}.</p>
      ) : null}

      <div className="grid grid-cols-1 gap-x-12 gap-y-8 border-t border-hairline pt-8 md:grid-cols-3">
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-medium tracking-normal">Delivery</h2>
          <p className="text-[13px] leading-relaxed text-body">
            {order.shipName}
            <br />
            {order.shipLine1}
            {order.shipLine2 ? `, ${order.shipLine2}` : ''}
            <br />
            {order.shipCity}, {order.shipRegion}
            {order.shipPostcode ? ` ${order.shipPostcode}` : ''}
            <br />
            {formatBdMobile(order.shipPhone)}
          </p>
          <p className="text-[12px] text-graphite">{SHIPPING_METHODS.find((m) => m.id === order.shippingMethod)?.label}</p>
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-medium tracking-normal">Payment</h2>
          <p className="text-[13px] leading-relaxed text-body">{order.paymentMethod}</p>
          {order.paymentType === 'cod' && order.paymentStatus === 'pending' ? (
            <p className="text-[12px] text-graphite">{formatMoney(order.total)} to pay the courier on delivery</p>
          ) : null}
          {order.refundedTotal > 0 ? <p className="text-[12px] text-graphite">Refunded {formatMoney(order.refundedTotal)}</p> : null}
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-medium tracking-normal">Summary</h2>
          <dl className="flex flex-col gap-1.5 text-[13px]">
            {[
              ['Subtotal', formatMoney(order.subtotal)],
              ...(order.discountTotal ? [[`Promo ${order.discountCode ?? ''}`, `−${formatMoney(order.discountTotal)}`]] : []),
              ['Delivery', order.shippingTotal ? formatMoney(order.shippingTotal) : 'Free'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-body">{k}</dt>
                <dd className="tabular">{v}</dd>
              </div>
            ))}
            <div className="mt-1 flex justify-between border-t border-hairline pt-2 font-medium">
              <dt>Total</dt>
              <dd className="tabular">{formatMoney(order.total)}</dd>
            </div>
            <p className="text-[12px] text-graphite">Includes {formatMoney(order.vatTotal)} VAT</p>
          </dl>
        </section>
      </div>
    </div>
  );
}
