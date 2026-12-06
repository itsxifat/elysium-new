import Image from 'next/image';
import Link from 'next/link';
import { PrintButton } from '@/components/admin/PrintButton';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile } from '@/lib/bd';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { getSettingsFresh } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { PAYMENT_LABELS, type PaymentType } from '@/lib/validation';

export const metadata = { title: 'Print orders' };

type Props = { searchParams: Promise<{ n?: string; doc?: string }> };

const NUMBER = /^EL-\d{4,10}$/;
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' });

/**
 * Invoices or packing slips for one or more orders, one per printed A4 page. The admin frame is
 * hidden when printing (admin layout), so only the documents go to paper. Packing slips carry no
 * prices, except the cash the courier must collect.
 */
export default async function PrintOrders({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const doc = sp.doc === 'invoice' ? 'invoice' : 'slip';
  const numbers = [...new Set((sp.n ?? '').split(',').map((x) => x.trim()).filter((x) => NUMBER.test(x)))].slice(0, 50);
  const [orders, s] = await Promise.all([
    numbers.length ? db.order.findMany({ where: { number: { in: numbers } }, include: { items: true }, orderBy: { createdAt: 'asc' } }) : [],
    getSettingsFresh(),
  ]);
  const title = doc === 'invoice' ? 'Invoice' : 'Packing slip';
  const other = doc === 'invoice' ? 'slip' : 'invoice';

  return (
    <>
      <style>{'@page { size: A4; margin: 14mm; }'}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-[1.1] tracking-[-0.02em]">
            {orders.length === 1 ? `${title} · ${orders[0]!.number}` : `${orders.length} ${doc === 'invoice' ? 'invoices' : 'packing slips'}`}
          </h1>
          <span className="text-[13px] text-graphite">One A4 page per order. Use your browser’s print dialog, or save as PDF.</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {orders.length ? (
            <Link href={`/admin/orders/print?doc=${other}&n=${orders.map((o) => o.number).join(',')}`} className="btn btn-secondary h-10 text-[12px]">
              Show {other === 'invoice' ? 'invoices' : 'packing slips'}
            </Link>
          ) : null}
          {orders.length ? <PrintButton /> : null}
        </div>
      </div>

      {!orders.length ? (
        <p className="card card-pad text-[13px] text-graphite">
          No orders to print. Open an order, or select orders in the list, and choose print.{' '}
          <Link href="/admin/orders" className="underline underline-offset-4">
            Back to orders
          </Link>
        </p>
      ) : null}

      {orders.map((o, idx) => {
        const units = o.items.reduce((n, i) => n + i.quantity, 0);
        const cod = o.paymentType === 'cod' && o.paymentStatus === 'pending';
        return (
          <article
            key={o.id}
            className={cn(
              'card flex flex-col gap-8 p-[clamp(20px,4vw,48px)] text-[13px] text-ink print:rounded-none print:p-0 print:shadow-none',
              idx < orders.length - 1 && 'print:break-after-page',
            )}
          >
            <header className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex flex-col gap-3">
                <Image src="/brand/logo-black.png" alt={s.storeName} width={132} height={27} unoptimized className="h-auto w-[132px]" />
                <span className="flex flex-col text-[12px] leading-relaxed text-graphite">
                  {s.careEmail ? <span>{s.careEmail}</span> : null}
                  {s.carePhone ? <span className="tabular">{formatBdMobile(s.carePhone)}</span> : null}
                  {doc === 'invoice' && s.vatNumber ? <span>BIN {s.vatNumber}</span> : null}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1 text-right">
                <span className="text-[22px] leading-none tracking-[-0.02em]">{title}</span>
                <span className="tabular text-[15px] font-medium">{o.number}</span>
                <span className="text-[12px] text-graphite">{day.format(o.createdAt)}</span>
              </div>
            </header>

            <div className="grid grid-cols-2 gap-6 max-sm:grid-cols-1 print:grid-cols-2">
              <section className="flex flex-col gap-1.5">
                <h2 className="text-[12px] font-normal tracking-normal text-graphite">Deliver to</h2>
                <address className="leading-[1.6] not-italic">
                  <span className="font-medium">{o.shipName}</span>
                  <br />
                  {o.shipLine1}
                  {o.shipLine2 ? (
                    <>
                      <br />
                      {o.shipLine2}
                    </>
                  ) : null}
                  <br />
                  {o.shipCity}, {o.shipRegion}
                  {o.shipPostcode ? ` ${o.shipPostcode}` : ''}
                  {o.shipPhone ? (
                    <>
                      <br />
                      <span className="tabular">{formatBdMobile(o.shipPhone)}</span>
                    </>
                  ) : null}
                </address>
              </section>
              <section className="flex flex-col gap-1.5">
                <h2 className="text-[12px] font-normal tracking-normal text-graphite">Delivery and payment</h2>
                <p className="leading-[1.6]">
                  {o.shippingMethod === 'express' ? 'Express' : 'Standard'} delivery
                  {o.trackingNumber ? (
                    <>
                      <br />
                      Consignment <span className="tabular">{o.trackingNumber}</span>
                    </>
                  ) : null}
                  <br />
                  {o.paymentType === 'cod' ? PAYMENT_LABELS.cod : `Paid with ${o.paymentMethod || (PAYMENT_LABELS[o.paymentType as PaymentType] ?? o.paymentType)}`}
                </p>
                {cod ? (
                  <p className="mt-1 self-start rounded-control border-2 border-ink px-3 py-2 text-[15px] font-semibold">
                    Collect <span className="tabular">{formatMoney(o.total - o.refundedTotal)}</span> in cash
                  </p>
                ) : null}
              </section>
            </div>

            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-ink text-left text-[11px] text-graphite">
                  {doc === 'slip' ? <th scope="col" className="w-8 pb-2 font-medium" aria-label="Packed" /> : null}
                  <th scope="col" className="pb-2 font-medium">
                    Item
                  </th>
                  <th scope="col" className="pb-2 font-medium">
                    SKU
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Qty
                  </th>
                  {doc === 'invoice' ? (
                    <>
                      <th scope="col" className="pb-2 text-right font-medium">
                        Price
                      </th>
                      <th scope="col" className="pb-2 text-right font-medium">
                        Total
                      </th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id} className="border-b border-line align-top">
                    {doc === 'slip' ? (
                      <td className="py-3">
                        <span aria-hidden="true" className="mt-0.5 block h-4 w-4 rounded-[4px] border border-ink" />
                      </td>
                    ) : null}
                    <td className="py-3 pr-3">
                      <span className="font-medium">{i.name}</span>
                      <br />
                      <span className="text-graphite">
                        {i.colour} · {i.size}
                      </span>
                    </td>
                    <td className="tabular py-3 pr-3 text-graphite">{i.sku}</td>
                    <td className="tabular py-3 text-right">{i.quantity}</td>
                    {doc === 'invoice' ? (
                      <>
                        <td className="tabular py-3 text-right">{formatMoney(i.price)}</td>
                        <td className="tabular py-3 text-right">{formatMoney(i.price * i.quantity)}</td>
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>

            {doc === 'invoice' ? (
              <dl className="ml-auto flex w-full max-w-[300px] flex-col gap-2">
                {[
                  ['Subtotal', formatMoney(o.subtotal)],
                  ...(o.discountTotal ? [[`Discount${o.discountCode ? ` (${o.discountCode})` : ''}`, `−${formatMoney(o.discountTotal)}`]] : []),
                  ['Delivery', o.shippingTotal ? formatMoney(o.shippingTotal) : 'Free'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-graphite">{k}</dt>
                    <dd className="tabular">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-t border-ink pt-2 text-[15px] font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular">{formatMoney(o.total)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-[12px] text-graphite">
                  <dt>Includes VAT</dt>
                  <dd className="tabular">{formatMoney(o.vatTotal)}</dd>
                </div>
                {o.refundedTotal ? (
                  <div className="flex justify-between gap-4 text-[12px]">
                    <dt className="text-graphite">Refunded</dt>
                    <dd className="tabular">−{formatMoney(o.refundedTotal)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-[12px] text-graphite">
                {units} {units === 1 ? 'piece' : 'pieces'} in this parcel. Check each one off as you pack it.
              </p>
            )}

            {o.giftMessage ? (
              <section className="flex flex-col gap-1.5 rounded-control bg-bone p-4 print:border print:border-line print:bg-transparent">
                <h2 className="text-[12px] font-normal tracking-normal text-graphite">Gift note</h2>
                <p className="leading-[1.6]">“{o.giftMessage}”</p>
              </section>
            ) : null}

            <footer className="mt-auto border-t border-line pt-4 text-[11px] leading-relaxed text-graphite">
              Thank you for shopping with {s.storeName}. Exchanges within {s.returnWindowDays} days of delivery: start one from your account or contact client care.
            </footer>
          </article>
        );
      })}
    </>
  );
}
