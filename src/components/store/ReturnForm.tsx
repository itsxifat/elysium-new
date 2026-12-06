'use client';

import { useActionState, useState } from 'react';
import { requestReturn } from '@/actions/account';
import { FieldError } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { RETURN_REASONS } from '@/lib/order-status';
import type { FormState } from '@/lib/validation';

type Item = { id: string; name: string; colour: string; size: string; price: number; available: number };

export function ReturnForm({ orderId, items, closes }: { orderId: string; items: Item[]; closes: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(requestReturn.bind(null, orderId), {});
  const [qty, setQty] = useState<Record<string, number>>({});
  const refund = items.reduce((s, it) => s + (qty[it.id] ?? 0) * it.price, 0);

  if (state.ok) {
    return (
      <p role="status" className="notice notice-success">
        {state.message}
      </p>
    );
  }
  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => setOpen(true)} className="btn btn-secondary">
          Start a return
        </button>
        <span className="text-[12px] text-graphite">Free returns until {closes}</span>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-6 rounded-card bg-bone p-6" noValidate>
      <h3 className="text-[15px] tracking-normal">Start a return</h3>
      {state.message ? (
        <p role="alert" className="notice notice-error">
          {state.message}
        </p>
      ) : null}
      <fieldset>
        <legend className="label">Which pieces?</legend>
        <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
          {items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-4 py-3 text-[13px]">
              <span>
                <span className="font-medium">{it.name}</span>
                <span className="block text-graphite">
                  {it.colour} · {it.size} · {formatMoney(it.price)}
                </span>
              </span>
              {it.available > 0 ? (
                <label className="flex items-center gap-2">
                  <span className="sr-only">Quantity of {it.name} to return</span>
                  <select
                    name={`qty_${it.id}`}
                    value={qty[it.id] ?? 0}
                    onChange={(e) => setQty((q) => ({ ...q, [it.id]: Number(e.target.value) }))}
                    className="field field-sm w-20"
                  >
                    {Array.from({ length: it.available + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="text-[12px] text-graphite">Already returned</span>
              )}
            </li>
          ))}
        </ul>
        <FieldError id="rt-items-error" message={state.errors?.items} />
      </fieldset>
      <div>
        <label htmlFor="rt-reason" className="label">
          Reason
        </label>
        <select id="rt-reason" name="reason" defaultValue="" className="field" aria-invalid={state.errors?.reason ? true : undefined}>
          <option value="" disabled>
            Choose a reason
          </option>
          {RETURN_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <FieldError id="rt-reason-error" message={state.errors?.reason} />
      </div>
      <div>
        <label htmlFor="rt-note" className="label">
          Anything else? <span className="font-normal text-graphite">(optional)</span>
        </label>
        <textarea id="rt-note" name="note" rows={3} maxLength={500} className="field min-h-[88px]" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-5">
        <span className="text-[13px]">
          Estimated refund <span className="tabular font-medium">{formatMoney(refund)}</span>
        </span>
        <div className="flex gap-2 max-md:w-full max-md:[&>button]:flex-1">
          <button type="button" onClick={() => setOpen(false)} className="btn btn-quiet">
            Cancel
          </button>
          <button type="submit" disabled={pending || refund === 0} className="btn btn-primary">
            {pending ? 'Requesting…' : 'Request return'}
          </button>
        </div>
      </div>
    </form>
  );
}
