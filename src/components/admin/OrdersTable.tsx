'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fulfilOrders } from '@/actions/admin-orders';
import { COURIER_LABELS, type Courier } from '@/lib/courier-meta';
import { Chip } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/order-status';
import { PAYMENT_LABELS, type PaymentType } from '@/lib/validation';

export type OrderRow = {
  id: string;
  number: string;
  name: string;
  email: string;
  placed: string;
  items: number;
  total: number;
  status: string;
  paymentStatus: string;
  openReturn: boolean;
  shippingMethod: string;
  paymentType: string;
  district: string;
  /** "Pathao · in transit" when booked with a connected courier. */
  courier: string;
};

export function OrdersTable({ rows, couriersOn }: { rows: OrderRow[]; couriersOn: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const selectable = rows.filter((r) => r.status === 'unfulfilled');
  const all = selectable.length > 0 && selectable.every((r) => selected.has(r.id));
  const some = selected.size > 0 && !all;

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function fulfil() {
    // Oldest first, ten at a time: each courier booking is a call to the courier, and a long batch
    // would outlast the server's request timeout.
    const ids = rows.filter((r) => selected.has(r.id)).map((r) => r.id).reverse();
    start(async () => {
      let count = 0;
      const booked: Partial<Record<Courier, number>> = {};
      const failed: string[] = [];
      for (let i = 0; i < ids.length; i += 10) {
        setMessage(ids.length > 10 ? `Booking ${Math.min(i + 10, ids.length)} of ${ids.length}…` : '');
        const r = await fulfilOrders(ids.slice(i, i + 10));
        count += r.count;
        failed.push(...r.failed);
        for (const [c, n] of Object.entries(r.booked)) booked[c as Courier] = (booked[c as Courier] ?? 0) + (n ?? 0);
      }
      setSelected(new Set());
      const by = Object.entries(booked).map(([c, n]) => `${n} ${COURIER_LABELS[c as Courier]}`);
      const done = count ? `${count} ${count === 1 ? 'order' : 'orders'} ${by.length ? `booked: ${by.join(', ')}` : 'marked as fulfilled'}.` : '';
      setMessage([done, failed.length ? `${failed.length} not booked. ${failed.slice(0, 2).join(' ')}${failed.length > 2 ? ' …' : ''}` : ''].filter(Boolean).join(' ') || 'Those orders could not be fulfilled.');
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-panel bg-faint px-6 py-2 max-md:px-[18px]" aria-live="polite">
        {selected.size ? (
          <>
            <span className="text-[13px] font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSelected(new Set())} className="btn btn-quiet btn-sm">
                Clear
              </button>
              <a
                href={`/admin/orders/print?doc=slip&n=${rows.filter((r) => selected.has(r.id)).map((r) => r.number).join(',')}`}
                target="_blank"
                rel="noopener"
                className="btn btn-quiet btn-sm"
              >
                Print slips
              </a>
              <button type="button" onClick={fulfil} disabled={pending} className="btn btn-primary btn-sm">
                {pending ? (couriersOn ? 'Booking…' : 'Fulfilling…') : couriersOn ? 'Book couriers' : 'Mark as fulfilled'}
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="text-[13px] text-graphite">{message || (couriersOn ? 'Select unfulfilled orders to book them with their couriers together.' : 'Select unfulfilled orders to fulfil them together.')}</span>
            {selectable.length ? (
              <button type="button" onClick={() => setSelected(new Set(selectable.map((r) => r.id)))} className="btn btn-quiet btn-sm md:hidden">
                Select all {selectable.length}
              </button>
            ) : null}
          </>
        )}
      </div>

      {/* Phones: one card per order. The whole card opens the order; the box beside it selects. */}
      <ul className="md:hidden">
        {rows.map((o) => {
          const pay = PAYMENT_STATUS[o.paymentStatus];
          const st = ORDER_STATUS[o.status];
          return (
            <li key={o.id} className={cn('relative flex gap-3 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0', selected.has(o.id) && 'bg-faint')}>
              {selectable.length ? (
                <span className="relative z-10 -my-1 -ml-1.5 flex w-8 shrink-0 justify-center pt-1">
                  {o.status === 'unfulfilled' ? (
                    <input type="checkbox" className="box" aria-label={`Select order ${o.number}`} checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                  ) : null}
                </span>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/admin/orders/${o.number}`} className="text-[14px] font-medium whitespace-nowrap after:absolute after:inset-0">
                    {o.number}
                    {o.shippingMethod !== 'standard' ? <span className="ml-2 text-[11px] font-normal text-graphite capitalize">{o.shippingMethod}</span> : null}
                  </Link>
                  <span className="tabular text-[14px] font-medium">{formatMoney(o.total)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-[12px] text-graphite">
                  <span className="truncate">
                    {o.name} · {o.district}
                  </span>
                  <span className="shrink-0 whitespace-nowrap">{o.placed}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <Chip tone={pay?.tone ?? 'neutral'}>{pay?.label ?? o.paymentStatus}</Chip>
                  <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? o.status}</Chip>
                  {o.openReturn ? <Chip tone="attention">Return open</Chip> : null}
                  {o.courier ? <span className="text-[11px] text-graphite">{o.courier} ·</span> : null}
                  <span className="text-[11px] text-graphite">
                    {PAYMENT_LABELS[o.paymentType as PaymentType] ?? o.paymentType} · {o.items} {o.items === 1 ? 'item' : 'items'}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="overflow-x-auto max-md:hidden">
        <table className="table">
          <thead>
            <tr>
              <th scope="col" className="w-12">
                <input
                  type="checkbox"
                  className="box"
                  aria-label="Select all unfulfilled orders on this page"
                  checked={all}
                  disabled={!selectable.length}
                  ref={(el) => {
                    if (el) el.indeterminate = some;
                  }}
                  onChange={() => setSelected(all ? new Set() : new Set(selectable.map((r) => r.id)))}
                />
              </th>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Placed</th>
              <th scope="col">Payment</th>
              <th scope="col">Fulfilment</th>
              <th scope="col" className="num">
                Items
              </th>
              <th scope="col" className="num">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id} aria-selected={selected.has(o.id) || undefined}>
                <td>
                  {o.status === 'unfulfilled' ? (
                    <input type="checkbox" className="box" aria-label={`Select order ${o.number}`} checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                  ) : null}
                </td>
                <td>
                  <Link href={`/admin/orders/${o.number}`} className="font-medium underline-offset-4 hover:underline">
                    {o.number}
                  </Link>
                  {o.shippingMethod !== 'standard' ? <span className="ml-2 text-[11px] text-graphite capitalize">{o.shippingMethod}</span> : null}
                </td>
                <td>
                  <span className="flex flex-col gap-0.5">
                    <span>{o.name}</span>
                    <span className="text-[12px] text-graphite">
                      {o.district} · {o.email}
                    </span>
                  </span>
                </td>
                <td className="whitespace-nowrap text-graphite">{o.placed}</td>
                <td>
                  <span className="flex flex-col items-start gap-1">
                    <Chip tone={PAYMENT_STATUS[o.paymentStatus]?.tone ?? 'neutral'}>{PAYMENT_STATUS[o.paymentStatus]?.label ?? o.paymentStatus}</Chip>
                    <span className="text-[11px] text-graphite">{PAYMENT_LABELS[o.paymentType as PaymentType] ?? o.paymentType}</span>
                  </span>
                </td>
                <td>
                  <span className="flex flex-col items-start gap-1">
                    <span className="flex flex-wrap gap-1.5">
                      <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                      {o.openReturn ? <Chip tone="attention">Return open</Chip> : null}
                    </span>
                    {o.courier ? <span className="text-[11px] text-graphite">{o.courier}</span> : null}
                  </span>
                </td>
                <td className="num">{o.items}</td>
                <td className="num">{formatMoney(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
