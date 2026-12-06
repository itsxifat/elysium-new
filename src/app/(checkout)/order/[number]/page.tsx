import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OrderProgress } from '@/components/store/OrderProgress';
import { Mark } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { loadOrderFor, maskEmail } from '@/lib/order-access';
import { formatBdMobile } from '@/lib/bd';
import { SHIPPING_METHODS } from '@/lib/pricing';
import { deliveryWindow, formatDate, formatWindow } from '@/lib/utils';

export const metadata: Metadata = { title: 'Order confirmed', robots: { index: false, follow: false } };

type Props = { params: Promise<{ number: string }> };

export default async function OrderConfirmationPage({ params }: Props) {
  const order = await loadOrderFor((await params).number);
  if (!order) notFound();

  const first = order.shipName.split(' ')[0];
  const eta = formatWindow(deliveryWindow(order.shippingMethod, order.deliveryZone, order.createdAt));
  const method = SHIPPING_METHODS.find((m) => m.id === order.shippingMethod)?.label ?? 'Standard delivery';
  const cod = order.paymentType === 'cod' && order.paymentStatus === 'pending';

  return (
    <div className="px-gutter pt-10 pb-16 md:pt-[clamp(64px,6.7vw,96px)] md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mx-auto flex max-w-[880px] flex-col gap-9 md:gap-12">
        <div className="flex flex-col items-start gap-4">
          <Mark size={48} className="mb-2" />
          <span className="text-[12px] text-graphite">{order.status === 'cancelled' ? 'Order cancelled' : 'Order confirmed'}</span>
          <h1 className="text-[clamp(32px,3.4vw,52px)] leading-none tracking-[-0.035em]">Thank you, {first}.</h1>
          <p className="max-w-[54ch] text-[15px] leading-relaxed text-body md:text-[16px]">
            We’ve sent a confirmation to {maskEmail(order.email)} and will text {formatBdMobile(order.shipPhone)} when your order is on its way.
            {cod ? ` Please have ${formatMoney(order.total)} ready for the courier.` : ''}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-5 rounded-card bg-bone p-5 sm:grid-cols-3 md:gap-6 md:p-6">
          <div className="flex flex-col gap-1.5">
            <dt className="text-[12px] text-graphite">Order number</dt>
            <dd className="text-[15px] font-medium">{order.number}</dd>
          </div>
          <div className="flex flex-col gap-1.5">
            <dt className="text-[12px] text-graphite">Placed</dt>
            <dd className="text-[15px] font-medium">{formatDate(order.createdAt)}</dd>
          </div>
          <div className="flex flex-col gap-1.5 max-sm:col-span-2">
            <dt className="text-[12px] text-graphite">Estimated delivery</dt>
            <dd className="text-[15px] font-medium">{eta}</dd>
          </div>
        </dl>

        <section aria-labelledby="progress-title">
          <h2 id="progress-title" className="mb-6 text-[15px] tracking-normal">
            Order progress
          </h2>
          <OrderProgress
            status={order.status}
            createdAt={order.createdAt}
            fulfilledAt={order.fulfilledAt}
            deliveredAt={order.deliveredAt}
            eta={eta}
            trackingNumber={order.trackingNumber}
          />
        </section>

        <div className="grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-3">
          <section aria-labelledby="ship-title" className="flex flex-col gap-3">
            <h2 id="ship-title" className="text-[15px] tracking-normal">
              Delivery
            </h2>
            <p className="text-[14px] leading-[1.65] text-body">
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
            <p className="text-[13px] text-graphite">
              {method} — {order.shippingTotal === 0 ? 'free' : formatMoney(order.shippingTotal)}
            </p>
            {order.giftMessage ? <p className="text-[13px] text-graphite">Gift note: “{order.giftMessage}”</p> : null}
          </section>
          <section aria-labelledby="pay-title" className="flex flex-col gap-3">
            <h2 id="pay-title" className="text-[15px] tracking-normal">
              Payment
            </h2>
            <p className="text-[14px] leading-[1.65] text-body">
              {order.paymentMethod}
              <br />
              {cod ? `${formatMoney(order.total)} to pay on delivery` : 'Paid'}
            </p>
          </section>
          <section aria-labelledby="items-title" className="flex flex-col gap-3.5">
            <h2 id="items-title" className="text-[15px] tracking-normal">
              Items
            </h2>
            <dl className="flex flex-col gap-2.5 text-[13px]">
              {order.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-4">
                  <dt className="text-body">
                    {it.name} × {it.quantity}
                    <span className="block text-[12px] text-graphite">
                      {it.colour} · {it.size}
                    </span>
                  </dt>
                  <dd className="tabular">{formatMoney(it.price * it.quantity)}</dd>
                </div>
              ))}
              {order.discountTotal > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-body">Promo {order.discountCode}</dt>
                  <dd className="tabular">−{formatMoney(order.discountTotal)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-body">Delivery</dt>
                <dd className="tabular">{order.shippingTotal ? formatMoney(order.shippingTotal) : 'Free'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-hairline pt-3">
                <dt className="font-medium">{cod ? 'Total to pay' : 'Total paid'}</dt>
                <dd className="tabular font-medium">{formatMoney(order.total)}</dd>
              </div>
              <p className="text-[12px] text-graphite">Includes {formatMoney(order.vatTotal)} VAT</p>
            </dl>
          </section>
        </div>

        <div className="flex flex-wrap gap-2 max-md:flex-col">
          <Link href={order.userId ? `/account/orders/${order.number}` : '/account/register'} className="btn btn-primary btn-lg px-8">
            {order.userId ? 'Track your order' : 'Create an account'}
          </Link>
          <Link href="/" className="btn btn-secondary btn-lg px-8">
            Continue shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
