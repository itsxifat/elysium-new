import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { CourierPanel, type ShipmentView } from '@/components/admin/CourierPanel';
import { DeliveryHistory } from '@/components/admin/DeliveryHistory';
import { NoteForm, OrderStatusActions, RefundForm, ReturnActions, TrackingForm } from '@/components/admin/OrderActions';
import { Card } from '@/components/admin/ui';
import { ChevronLeft, PhoneIcon, PrinterIcon, WhatsAppIcon } from '@/components/icons';
import { Breadcrumbs, Chip, ProductImage, Swatch } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { orderItemImages } from '@/lib/order-images';
import { ORDER_STATUS, PAYMENT_STATUS, RETURN_STATUS } from '@/lib/order-status';
import { ZONE_LABELS, formatBdMobile, whatsappLink, type DeliveryZone } from '@/lib/bd';
import { deliveryNote, type ShippingMethod } from '@/lib/pricing';
import { DEVICE_LABELS, SOURCE_LABELS, type Device, type TrafficSource } from '@/lib/track';
import { cn, formatDate, formatWhen, plural } from '@/lib/utils';
import { CAN_CANCEL, COURIER_LABELS, isCourier, trackingUrl } from '@/lib/courier-meta';
import { enabledCouriers, routeOrder } from '@/lib/couriers';
import { fraudReport } from '@/lib/couriers/fraud';
import { prettyStatus } from '@/lib/couriers/status';
import { syncIfDue } from '@/lib/couriers/shipments';
import { PAYMENT_LABELS } from '@/lib/validation';

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: `Order ${(await params).number}` };
}

const dt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' });

export default async function AdminOrder({ params }: Props) {
  await requireAdmin();
  const { number } = await params;
  if (!/^EL-\d{4,10}$/.test(number)) notFound();
  const order = await db.order.findUnique({
    where: { number },
    include: {
      items: true,
      events: { orderBy: { createdAt: 'desc' } },
      returns: { orderBy: { createdAt: 'desc' } },
      shipments: { orderBy: { createdAt: 'desc' } },
      contact: { select: { id: true, name: true, createdAt: true, tags: true, _count: { select: { orders: true } } } },
    },
  });
  if (!order) notFound();
  const itemById = new Map(order.items.map((i) => [i.id, i]));
  const photos = await orderItemImages(order.items);
  const wa = order.shipPhone ? whatsappLink(order.shipPhone) : null;
  const units = order.items.reduce((n, i) => n + i.quantity, 0);
  const refundable = order.total - order.refundedTotal;
  const status = ORDER_STATUS[order.status];
  const pay = PAYMENT_STATUS[order.paymentStatus];

  // Courier: the live booking, earlier ones, and where the rules would send it if it isn't booked yet.
  after(syncIfDue);
  const enabled = [...(await enabledCouriers())];
  const live = order.shipments.find((x) => x.active && isCourier(x.courier));
  const active: ShipmentView | null = live
    ? {
        courier: live.courier as ShipmentView['courier'],
        status: live.status,
        said: prettyStatus(live.courierStatus),
        consignment: live.trackingCode || live.consignmentId,
        trackingUrl: trackingUrl(live.courier, live.courier === 'pathao' ? live.consignmentId : live.trackingCode, order.shipPhone),
        reason: live.reason,
        cod: live.codAmount,
        fee: live.deliveryFee,
        synced: live.syncedAt ? formatWhen(live.syncedAt) : '',
        canCancel: CAN_CANCEL[live.courier as ShipmentView['courier']],
      }
    : null;
  const route = order.status === 'unfulfilled' && !live && enabled.length ? await routeOrder(order) : null;
  const history = order.shipPhone ? await fraudReport(order.shipPhone, 'cached', order.id) : null;

  return (
    <>
      <div className="flex flex-col gap-4">
        <Breadcrumbs items={[{ label: 'Orders', href: '/admin/orders' }, { label: order.number }]} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/admin/orders" aria-label="Back to orders" className="icon-btn -ml-3 md:hidden">
                <ChevronLeft />
              </Link>
              <h1 className="text-[26px] leading-[1.1] tracking-[-0.02em]">{order.number}</h1>
              <Chip tone={pay?.tone ?? 'neutral'}>{pay?.label ?? order.paymentStatus}</Chip>
              <Chip tone={status?.tone ?? 'neutral'}>{status?.label ?? order.status}</Chip>
            </div>
            <span className="text-[13px] text-graphite">
              Placed {dt.format(order.createdAt)} · {plural(units, 'item')} · {formatMoney(order.total)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/admin/orders/print?doc=slip&n=${order.number}`} target="_blank" rel="noopener" className="btn btn-inverse h-10 text-[12px]">
              <PrinterIcon />
              Packing slip
            </a>
            <a href={`/admin/orders/print?doc=invoice&n=${order.number}`} target="_blank" rel="noopener" className="btn btn-inverse h-10 text-[12px]">
              Invoice
            </a>
            <OrderStatusActions orderId={order.id} status={order.status} bookLabel={route?.courier ? COURIER_LABELS[route.courier] : undefined} booked={Boolean(live)} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <Card title={`Items · ${plural(units, 'unit')}`} pad={false}>
            <ul>
              {order.items.map((i) => (
                <li key={i.id} className="flex items-center gap-4 border-b border-hairline px-6 py-4 last:border-b-0 max-md:gap-3 max-md:px-[18px]">
                  <ProductImage src={photos.get(i.id) ?? null} alt="" tone={i.colourHex} sizes="48px" className="h-16 w-12 shrink-0 rounded-[10px]" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {i.productId ? (
                      <Link href={`/admin/products/${i.productId}`} className="text-[14px] font-medium hover:underline hover:underline-offset-4">
                        {i.name}
                      </Link>
                    ) : (
                      <span className="text-[14px] font-medium">{i.name}</span>
                    )}
                    <span className="flex flex-wrap items-center gap-2 text-[12px] text-graphite">
                      <Swatch hex={i.colourHex} />
                      {i.colour} · {i.size} · <span className="tabular">{i.sku}</span>
                    </span>
                    <span className="tabular text-[12px] text-graphite md:hidden">
                      {formatMoney(i.price)} × {i.quantity}
                    </span>
                    {i.returnedQty ? <span className="text-[12px] text-attention">{i.returnedQty} returned</span> : null}
                  </div>
                  <span className="tabular text-[13px] text-graphite max-md:hidden">
                    {formatMoney(i.price)} × {i.quantity}
                  </span>
                  <span className="tabular w-24 shrink-0 text-right text-[14px] font-medium max-md:w-auto">{formatMoney(i.price * i.quantity)}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Payment">
            <dl className="flex flex-col gap-2.5 text-[13px]">
              {[
                ['Subtotal', formatMoney(order.subtotal)],
                ...(order.discountTotal ? [[`Discount${order.discountCode ? ` · ${order.discountCode}` : ''}`, `−${formatMoney(order.discountTotal)}`]] : []),
                [`Delivery · ${order.shippingMethod === 'express' ? 'express' : 'standard'}`, order.shippingTotal ? formatMoney(order.shippingTotal) : 'Free'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-graphite">{k}</dt>
                  <dd className="tabular">{v}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-hairline pt-3 text-[15px] font-medium">
                <dt>Total</dt>
                <dd className="tabular">{formatMoney(order.total)}</dd>
              </div>
              <div className="flex justify-between gap-4 text-[12px] text-graphite">
                <dt>VAT included in the total</dt>
                <dd className="tabular">{formatMoney(order.vatTotal)}</dd>
              </div>
              {order.refundedTotal ? (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-graphite">Refunded</dt>
                    <dd className="tabular">−{formatMoney(order.refundedTotal)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 font-medium">
                    <dt>Net payment</dt>
                    <dd className="tabular">{formatMoney(refundable)}</dd>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between gap-4 pt-1 text-[12px] text-graphite">
                <dt>{order.paymentType === 'cod' ? 'Payment' : 'Paid with'}</dt>
                <dd>{order.paymentType === 'cod' ? `${PAYMENT_LABELS.cod}${order.paymentStatus === 'pending' ? ` · courier collects ${formatMoney(order.total)}` : ''}` : order.paymentMethod}</dd>
              </div>
            </dl>
            {order.status !== 'cancelled' && order.paymentStatus !== 'pending' && order.paymentStatus !== 'voided' ? (
              <details className="disclosure mt-5 border-t border-hairline">
                <summary className="text-[13px]">Issue a refund</summary>
                <div className="pb-2">
                  <RefundForm orderId={order.id} max={refundable} />
                </div>
              </details>
            ) : null}
          </Card>

          {order.returns.length ? (
            <Card title="Returns" pad={false}>
              <ul>
                {order.returns.map((r) => {
                  const lines = JSON.parse(r.items) as { orderItemId: string; quantity: number }[];
                  const rs = RETURN_STATUS[r.status];
                  return (
                    <li key={r.id} className="flex flex-col gap-3 border-b border-hairline px-6 py-5 last:border-b-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="flex items-center gap-3">
                          <Chip tone={rs?.tone ?? 'neutral'}>{rs?.label ?? r.status}</Chip>
                          <span className="text-[12px] text-graphite">Requested {formatDate(r.createdAt)}</span>
                        </span>
                        <span className="tabular text-[13px] font-medium">{formatMoney(r.refundAmount)}</span>
                      </div>
                      <ul className="flex flex-col gap-1 text-[13px]">
                        {lines.map((l) => {
                          const it = itemById.get(l.orderItemId);
                          return (
                            <li key={l.orderItemId}>
                              {l.quantity} × {it ? `${it.name} · ${it.colour}, ${it.size}` : 'Item'}
                            </li>
                          );
                        })}
                      </ul>
                      <p className="text-[13px]">
                        <span className="text-graphite">Reason: </span>
                        {r.reason}
                        {r.note ? <span className="text-graphite"> · “{r.note}”</span> : null}
                      </p>
                      <ReturnActions returnId={r.id} status={r.status} amount={Math.min(r.refundAmount, refundable)} />
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}

          <Card title="Timeline">
            <NoteForm targetId={order.id} kind="order" />
            <ol className="mt-6 flex flex-col">
              {order.events.map((ev, i) => (
                <li key={ev.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < order.events.length - 1 ? <span aria-hidden="true" className="absolute top-3 bottom-0 left-[4px] w-px bg-panel" /> : null}
                  <span aria-hidden="true" className={cn('relative mt-[5px] h-[9px] w-[9px] shrink-0 rounded-full', ev.kind === 'note' ? 'border border-ink bg-paper' : 'bg-ink')} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className={cn('text-[13px] leading-[1.5]', ev.kind === 'note' && 'rounded-[10px] bg-bone px-3 py-2')}>{ev.message}</p>
                    <span className="text-[12px] text-graphite">
                      {ev.author} · {dt.format(ev.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Card title="Courier">
            <CourierPanel
              orderId={order.id}
              orderStatus={order.status}
              active={active}
              route={route}
              enabled={enabled}
              past={order.shipments
                .filter((x) => x !== live)
                .map((x) => ({ id: x.id, courier: x.courier, status: x.status, consignment: x.trackingCode || x.consignmentId, when: formatDate(x.createdAt) }))}
            />
          </Card>
          <Card title="Customer">
            <div className="flex flex-col gap-1.5 text-[13px]">
              {order.contact ? (
                <Link href={`/admin/customers/${order.contact.id}`} className="font-medium underline underline-offset-4">
                  {order.contact.name || order.shipName}
                </Link>
              ) : (
                <span className="font-medium">{order.shipName}</span>
              )}
              <a href={`mailto:${order.email}`} className="break-all text-graphite hover:text-ink">
                {order.email}
              </a>
              {order.shipPhone ? <span className="tabular text-graphite">{formatBdMobile(order.shipPhone)}</span> : null}
              <span className="text-[12px] text-graphite">
                {order.contact ? `${plural(order.contact._count.orders, 'order')} · contact since ${formatDate(order.contact.createdAt)}` : 'Guest'}
                {order.userId ? ' · has an account' : ''}
              </span>
              <span className="text-[12px] text-graphite">
                Came from {SOURCE_LABELS[order.source as TrafficSource] ?? order.source}
                {order.device ? ` on ${(DEVICE_LABELS[order.device as Device] ?? order.device).toLowerCase()}` : ''}
              </span>
            </div>
            {order.shipPhone ? (
              <div className="mt-4 flex gap-2">
                <a href={`tel:${order.shipPhone}`} className="btn btn-quiet h-10 flex-1 text-[12px]">
                  <PhoneIcon />
                  Call
                </a>
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-quiet h-10 flex-1 text-[12px]">
                    <WhatsAppIcon />
                    WhatsApp
                  </a>
                ) : null}
              </div>
            ) : null}
          </Card>
          {order.shipPhone ? (
            <Card title="Delivery history" note={`Every parcel to ${formatBdMobile(order.shipPhone)}`}>
              <DeliveryHistory phone={order.shipPhone} orderId={order.id} initial={history} auto={order.status === 'unfulfilled'} compact />
            </Card>
          ) : null}
          <Card title="Shipping">
            <div className="flex flex-col gap-5">
              <address className="text-[13px] leading-[1.6] not-italic">
                {order.shipName}
                <br />
                {order.shipLine1}
                {order.shipLine2 ? (
                  <>
                    <br />
                    {order.shipLine2}
                  </>
                ) : null}
                <br />
                {order.shipCity}, {order.shipRegion}
                {order.shipPostcode ? ` ${order.shipPostcode}` : ''}
              </address>
              <p className="flex flex-col gap-1 text-[13px]">
                <span>
                  <span className="text-graphite">Zone: </span>
                  {ZONE_LABELS[order.deliveryZone as DeliveryZone] ?? order.deliveryZone}
                </span>
                <span>
                  <span className="text-graphite">Method: </span>
                  {order.shippingMethod === 'express' ? 'Express' : 'Standard'} · {deliveryNote(order.deliveryZone as DeliveryZone, order.shippingMethod as ShippingMethod)}
                </span>
              </p>
              {order.status !== 'cancelled' && !live ? <TrackingForm orderId={order.id} current={order.trackingNumber} /> : null}
              {order.giftMessage ? (
                <div className="flex flex-col gap-1.5 rounded-control bg-bone p-4">
                  <span className="text-[12px] text-graphite">Gift note</span>
                  <p className="text-[13px] leading-[1.5]">“{order.giftMessage}”</p>
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
