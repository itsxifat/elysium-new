import Link from 'next/link';
import { DeliveryHistory } from '@/components/admin/DeliveryHistory';
import { Card, PageHeader } from '@/components/admin/ui';
import { SearchIcon } from '@/components/icons';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile, normalizeBdMobile } from '@/lib/bd';
import { COURIERS, COURIER_LABELS } from '@/lib/courier-meta';
import { fraudReport, sourcesReady } from '@/lib/couriers/fraud';
import { db } from '@/lib/db';
import { formatMoney } from '@/lib/money';
import { ORDER_STATUS } from '@/lib/order-status';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Fraud check' };

type Props = { searchParams: Promise<{ phone?: string }> };

export default async function FraudCheckPage({ searchParams }: Props) {
  await requireAdmin();
  const raw = ((await searchParams).phone ?? '').trim().slice(0, 30);
  const phone = raw ? normalizeBdMobile(raw) : null;
  const [{ list }, report, orders] = await Promise.all([
    sourcesReady(),
    phone ? fraudReport(phone, 'cached') : null,
    phone
      ? db.order.findMany({
          where: { shipPhone: { endsWith: phone.slice(-10) } },
          orderBy: { createdAt: 'desc' },
          take: 12,
          select: { id: true, number: true, createdAt: true, status: true, total: true, shipName: true },
        })
      : [],
  ]);

  return (
    <>
      <PageHeader title="Fraud check" note="A mobile number’s delivery record: our own orders, and every courier’s across all the shops it delivers for." />

      <form role="search" className="card flex flex-wrap items-end gap-3 px-6 py-5 max-md:px-[18px]">
        <div className="flex-[1_1_240px] md:max-w-[360px]">
          <label htmlFor="fc-phone" className="label">
            Customer mobile
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <input
              id="fc-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              defaultValue={raw}
              placeholder="01712-345678"
              className="field field-sm tabular h-10 pl-9 max-md:text-[16px]"
              aria-invalid={raw && !phone ? true : undefined}
              aria-describedby={raw && !phone ? 'fc-phone-error' : undefined}
            />
          </div>
        </div>
        <button type="submit" className="btn btn-primary h-10 text-[12px]">
          Check
        </button>
        {raw && !phone ? (
          <p id="fc-phone-error" role="alert" className="w-full text-[12px] text-critical">
            Enter an 11-digit Bangladeshi mobile number, like 01712-345678.
          </p>
        ) : null}
      </form>

      {phone && report ? (
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-4">
            <Card title={formatBdMobile(phone)} note={orders[0] ? `Last ordered as ${orders[0].shipName}` : 'Never ordered from us'}>
              <DeliveryHistory key={phone} phone={phone} initial={report} auto />
            </Card>
          </div>
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
            <Card title="Orders from this number" pad={false}>
              {orders.length ? (
                <ul>
                  {orders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 border-b border-hairline px-6 py-3 last:border-b-0 max-md:px-[18px]">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <Link href={`/admin/orders/${o.number}`} className="text-[13px] font-medium underline-offset-4 hover:underline">
                          {o.number}
                        </Link>
                        <span className="text-[12px] text-graphite">
                          {formatDate(o.createdAt)} · {formatMoney(o.total)}
                        </span>
                      </span>
                      <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-6 py-6 text-[13px] text-graphite">No orders from this number yet.</p>
              )}
            </Card>
          </div>
        </div>
      ) : !raw ? (
        <Card title="What gets checked">
          <ul className="flex flex-col text-[13px]">
            <li className="flex items-center justify-between gap-3 border-b border-hairline py-3 first:pt-0">
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">Our store</span>
                <span className="text-[12px] text-graphite">Every order placed with this number: delivered, refused at the door, cancelled</span>
              </span>
              <Chip tone="ink">Always</Chip>
            </li>
            {COURIERS.map((c) => (
              <li key={c} className="flex items-center justify-between gap-3 border-b border-hairline py-3">
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{COURIER_LABELS[c]}</span>
                  <span className="text-[12px] text-graphite">Parcels delivered and cancelled for this number, across all {COURIER_LABELS[c]} merchants</span>
                </span>
                <Chip tone={list.includes(c) ? 'ink' : 'outline'}>{list.includes(c) ? 'Ready' : 'Not set up'}</Chip>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 py-3 last:pb-0">
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">BD Courier</span>
                <span className="text-[12px] text-graphite">Optional paid lookup that adds RedX, Paperfly and other couriers</span>
              </span>
              <Chip tone={list.includes('bdcourier') ? 'ink' : 'outline'}>{list.includes('bdcourier') ? 'Ready' : 'Not set up'}</Chip>
            </li>
          </ul>
          {list.length < 4 ? (
            <p className="mt-5 text-[12px] text-graphite">
              Set the couriers up in{' '}
              <Link href="/admin/couriers" className="text-ink underline underline-offset-4">
                Couriers
              </Link>
              . Each order page also shows its customer’s record.
            </p>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}
