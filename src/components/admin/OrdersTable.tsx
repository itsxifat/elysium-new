'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fulfilOrders } from '@/actions/admin-orders';
import { Chip } from '@/components/ui';
import { formatMoney } from '@/lib/money';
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
};

export function OrdersTable({ rows }: { rows: OrderRow[] }) {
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
    const ids = [...selected];
    start(async () => {
      const r = await fulfilOrders(ids);
      setSelected(new Set());
      setMessage(r.ok ? `${r.count} ${r.count === 1 ? 'order' : 'orders'} marked as fulfilled. Customers were emailed tracking.` : 'Those orders could not be fulfilled.');
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-panel bg-faint px-6 py-2" aria-live="polite">
        {selected.size ? (
          <>
            <span className="text-[13px] font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSelected(new Set())} className="btn btn-quiet btn-sm">
                Clear
              </button>
              <button type="button" onClick={fulfil} disabled={pending} className="btn btn-primary btn-sm">
                {pending ? 'Fulfilling…' : 'Mark as fulfilled'}
              </button>
            </div>
          </>
        ) : (
          <span className="text-[13px] text-graphite">{message || 'Select unfulfilled orders to fulfil them together.'}</span>
        )}
      </div>
      <div className="overflow-x-auto">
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
                  <span className="flex flex-wrap gap-1.5">
                    <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                    {o.openReturn ? <Chip tone="attention">Return open</Chip> : null}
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
