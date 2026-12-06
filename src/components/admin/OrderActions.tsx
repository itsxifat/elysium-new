'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { addOrderNote, cancelOrder, fulfilOrders, markDelivered, refundOrder, setTrackingNumber, updateReturn } from '@/actions/admin-orders';
import { FieldError, FormMessage } from '@/components/ui';
import { centsToInput, formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { FormState } from '@/lib/validation';

/**
 * Fulfil / deliver / cancel buttons for one order. Cancelling asks first. With a courier picked by the
 * routing rules, fulfilling books the parcel with it (bookLabel names the courier).
 */
export function OrderStatusActions({ orderId, status, bookLabel, booked }: { orderId: string; status: string; bookLabel?: string; booked?: boolean }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  if (status === 'cancelled' || status === 'delivered') return null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" aria-busy={pending}>
      {error ? (
        <p role="alert" className="w-full text-right text-[12px] text-critical">
          {error}
        </p>
      ) : null}
      {status === 'unfulfilled' ? (
        <>
          {confirming ? (
            <span className="flex flex-wrap items-center gap-2 text-[12px]" role="group" aria-label="Confirm cancellation">
              <span>Cancel and restock? A paid order is refunded in full.</span>
              <button type="button" disabled={pending} onClick={() => start(() => cancelOrder(orderId))} className="btn btn-danger btn-sm">
                {pending ? 'Cancelling…' : 'Yes, cancel order'}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="btn btn-quiet btn-sm">
                Keep order
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="btn btn-secondary h-10 text-[12px]">
              Cancel order
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError('');
                const r = await fulfilOrders([orderId]);
                if (!r.count) setError(r.failed[0] ?? 'This order couldn’t be fulfilled.');
              })
            }
            className="btn btn-primary h-10 text-[12px]"
          >
            {pending && !confirming ? (bookLabel ? 'Booking…' : 'Fulfilling…') : bookLabel ? `Book ${bookLabel}` : 'Mark as fulfilled'}
          </button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => start(() => markDelivered(orderId))} className={cn('btn h-10 text-[12px]', booked ? 'btn-secondary' : 'btn-primary')}>
          {pending ? 'Saving…' : 'Mark as delivered'}
        </button>
      )}
    </div>
  );
}

export function RefundForm({ orderId, max }: { orderId: string; max: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(refundOrder.bind(null, orderId), {});
  const e = state.errors ?? {};
  if (max <= 0) return <p className="text-[13px] text-graphite">This order has been refunded in full.</p>;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div>
        <label className="label" htmlFor="refund-amount">
          Amount <span className="font-normal text-graphite">(up to {formatMoney(max)})</span>
        </label>
        <div className="relative">
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-graphite">
            ৳
          </span>
          <input
            id="refund-amount"
            name="amount"
            inputMode="decimal"
            defaultValue={centsToInput(max)}
            className="field tabular pl-7"
            aria-invalid={e.amount ? true : undefined}
            aria-describedby={e.amount ? 'refund-amount-error' : undefined}
          />
        </div>
        <FieldError id="refund-amount-error" message={e.amount} />
      </div>
      <div>
        <label className="label" htmlFor="refund-reason">
          Reason <span className="font-normal text-graphite">(internal)</span>
        </label>
        <input id="refund-reason" name="reason" maxLength={200} className="field" placeholder="e.g. Goodwill for late delivery" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-secondary self-start">
        {pending ? 'Refunding…' : 'Issue refund'}
      </button>
    </form>
  );
}

export function TrackingForm({ orderId, current }: { orderId: string; current: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setTrackingNumber.bind(null, orderId), {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-2" noValidate>
      <label className="label" htmlFor="tracking">
        Courier consignment ID
      </label>
      <div className="flex gap-2">
        <input
          id="tracking"
          name="tracking"
          defaultValue={current}
          className="field field-sm tabular uppercase"
          aria-invalid={e.tracking ? true : undefined}
          aria-describedby={e.tracking ? 'tracking-error' : undefined}
        />
        <button type="submit" disabled={pending} className="btn btn-secondary btn-sm">
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
      <FieldError id="tracking-error" message={e.tracking} />
      {state.ok ? (
        <p role="status" className="text-[12px] text-positive">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

/** Internal note composer for an order. */
export function NoteForm({ targetId, kind = 'order' }: { targetId: string; kind?: 'order' }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addOrderNote.bind(null, targetId), {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="flex flex-col gap-2" noValidate>
      <label htmlFor={`note-${kind}`} className="sr-only">
        Add an internal note
      </label>
      <textarea
        id={`note-${kind}`}
        name="note"
        rows={3}
        maxLength={1000}
        placeholder="Add a note. Only your team can see it."
        className="field text-[13px]"
        aria-invalid={e.note ? true : undefined}
        aria-describedby={e.note ? `note-${kind}-error` : undefined}
      />
      <FieldError id={`note-${kind}-error`} message={e.note} />
      <button type="submit" disabled={pending} className="btn btn-secondary btn-sm self-end">
        {pending ? 'Saving…' : 'Add note'}
      </button>
    </form>
  );
}

export function ReturnActions({ returnId, status, amount }: { returnId: string; status: string; amount: number }) {
  const [pending, start] = useTransition();
  if (status === 'refunded' || status === 'rejected') return null;
  return (
    <div className="flex flex-wrap gap-2" aria-busy={pending}>
      {status === 'requested' ? (
        <button type="button" disabled={pending} onClick={() => start(() => updateReturn(returnId, 'received'))} className="btn btn-secondary btn-sm">
          Mark received
        </button>
      ) : null}
      <button type="button" disabled={pending} onClick={() => start(() => updateReturn(returnId, 'refunded'))} className="btn btn-primary btn-sm">
        Refund {formatMoney(amount)} and restock
      </button>
      <button type="button" disabled={pending} onClick={() => start(() => updateReturn(returnId, 'rejected'))} className="btn btn-quiet btn-sm">
        Decline
      </button>
    </div>
  );
}
