'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { bookWithCourier, cancelCourierBooking, refreshShipment } from '@/actions/admin-couriers';
import { fulfilOrders } from '@/actions/admin-orders';
import { ExternalIcon, RefreshIcon } from '@/components/icons';
import { Chip } from '@/components/ui';
import { COURIERS, COURIER_LABELS, SHIPMENT_STATUS, type Courier } from '@/lib/courier-meta';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

export type ShipmentView = {
  courier: Courier;
  status: string;
  said: string;
  consignment: string;
  trackingUrl: string | null;
  reason: string;
  cod: number;
  fee: number | null;
  synced: string;
  canCancel: boolean;
};

export type PastBooking = { id: string; courier: string; status: string; consignment: string; when: string };

type Props = {
  orderId: string;
  orderStatus: string;
  active: ShipmentView | null;
  past: PastBooking[];
  /** Where the rules would send this order; null when no courier is switched on. */
  route: { courier: Courier | null; reason: string } | null;
  enabled: Courier[];
};

type Msg = { ok: boolean; message: string } | null;

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p role={msg.ok ? 'status' : 'alert'} className={cn('text-[12px] leading-relaxed', msg.ok ? 'text-positive' : 'text-critical')}>
      {msg.message}
    </p>
  );
}

function Booked({ orderId, s }: { orderId: string; s: ShipmentView }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState(false);
  const st = SHIPMENT_STATUS[s.status];
  return (
    <div className="flex flex-col gap-4" aria-busy={pending}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[17px] leading-tight font-medium tracking-[-0.01em]">{COURIER_LABELS[s.courier]}</span>
          {s.trackingUrl ? (
            <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="tabular inline-flex items-center gap-1.5 text-[13px] underline underline-offset-4">
              {s.consignment}
              <ExternalIcon size={12} />
              <span className="sr-only">(opens {COURIER_LABELS[s.courier]} tracking)</span>
            </a>
          ) : (
            <span className="tabular text-[13px]">{s.consignment}</span>
          )}
        </div>
        <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? s.status}</Chip>
      </div>
      <dl className="flex flex-col gap-1.5 text-[12px]">
        {s.said ? (
          <div className="flex gap-2">
            <dt className="text-graphite">{COURIER_LABELS[s.courier]} says</dt>
            <dd>
              {s.said}
              {s.synced ? <span className="text-graphite"> · {s.synced}</span> : null}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-graphite">{s.cod ? 'To collect' : 'Payment'}</dt>
          <dd className="tabular">
            {s.cod ? formatMoney(s.cod) : 'Prepaid, nothing to collect'}
            {s.fee != null ? <span className="text-graphite"> · fee {formatMoney(s.fee)}</span> : null}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="shrink-0 text-graphite">Why</dt>
          <dd className="leading-relaxed">{s.reason}</dd>
        </div>
      </dl>
      <Note msg={msg} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => start(async () => setMsg(await refreshShipment(orderId)))} className="btn btn-secondary btn-sm">
          <RefreshIcon className={pending && !confirm ? 'animate-spin' : undefined} />
          Update status
        </button>
        {s.status === 'booked' ? (
          confirm ? (
            <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm cancelling the booking">
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setMsg(await cancelCourierBooking(orderId));
                    setConfirm(false);
                  })
                }
                className="btn btn-danger btn-sm"
              >
                {pending ? 'Cancelling…' : 'Yes, cancel booking'}
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="btn btn-quiet btn-sm">
                Keep
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => (s.canCancel ? setConfirm(true) : start(async () => setMsg(await cancelCourierBooking(orderId))))} className="btn btn-quiet btn-sm">
              Cancel booking
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}

function Book({ orderId, route, enabled }: { orderId: string; route: NonNullable<Props['route']>; enabled: Courier[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const [choice, setChoice] = useState<string>(route.courier ? 'auto' : (enabled[0] ?? 'manual'));
  const label = choice === 'auto' ? COURIER_LABELS[route.courier!] : choice === 'manual' ? null : COURIER_LABELS[choice as Courier];
  return (
    <div className="flex flex-col gap-4" aria-busy={pending}>
      <div className="flex flex-col gap-1">
        <span className="text-[17px] leading-tight font-medium tracking-[-0.01em]">{route.courier ? `Goes with ${COURIER_LABELS[route.courier]}` : 'No courier picked'}</span>
        <span className="text-[12px] leading-relaxed text-graphite">{route.reason}</span>
      </div>
      <div>
        <label className="label" htmlFor={`send-${orderId}`}>
          Send with
        </label>
        <select id={`send-${orderId}`} value={choice} onChange={(e) => setChoice(e.target.value)} className="field field-sm">
          {route.courier ? <option value="auto">{COURIER_LABELS[route.courier]}, as the rules say</option> : null}
          {COURIERS.filter((c) => enabled.includes(c) && c !== route.courier).map((c) => (
            <option key={c} value={c}>
              {COURIER_LABELS[c]}
            </option>
          ))}
          <option value="manual">Without a courier (own rider or pickup)</option>
        </select>
      </div>
      <Note msg={msg} />
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            if (choice === 'manual') {
              const r = await fulfilOrders([orderId], 'manual');
              setMsg(r.count ? { ok: true, message: 'Marked as fulfilled.' } : { ok: false, message: 'This order couldn’t be fulfilled.' });
            } else setMsg(await bookWithCourier(orderId, choice));
          })
        }
        className="btn btn-primary btn-sm self-start"
      >
        {pending ? 'Booking…' : label ? `Book ${label} and fulfil` : 'Mark as fulfilled'}
      </button>
    </div>
  );
}

export function CourierPanel({ orderId, orderStatus, active, past, route, enabled }: Props) {
  return (
    <div className="flex flex-col gap-5">
      {active ? (
        <Booked orderId={orderId} s={active} />
      ) : orderStatus === 'unfulfilled' && route ? (
        <Book orderId={orderId} route={route} enabled={enabled} />
      ) : orderStatus === 'unfulfilled' ? (
        <p className="text-[13px] leading-relaxed text-graphite">
          No courier is switched on.{' '}
          <Link href="/admin/couriers" className="text-ink underline underline-offset-4">
            Connect Steadfast, Pathao or CarryBee
          </Link>{' '}
          to book this order from here.
        </p>
      ) : (
        <p className="text-[13px] text-graphite">This order wasn’t sent with a connected courier.</p>
      )}
      {past.length ? (
        <div className="flex flex-col gap-2 border-t border-hairline pt-4">
          <span className="text-[12px] text-graphite">Earlier bookings</span>
          <ul className="flex flex-col gap-1.5 text-[12px]">
            {past.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>
                  {COURIER_LABELS[p.courier as Courier] ?? p.courier} · <span className="tabular">{p.consignment}</span>
                </span>
                <span className="shrink-0 text-graphite">
                  {SHIPMENT_STATUS[p.status]?.label ?? p.status} · {p.when}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
