'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { createDiscount, deleteDiscount, toggleDiscount } from '@/actions/admin-catalog';
import { FieldError, FormMessage } from '@/components/ui';
import type { FormState } from '@/lib/validation';

export function DiscountForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createDiscount, {});
  const [type, setType] = useState('percent');
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setType('percent');
    }
  }, [state]);
  const e = state.errors ?? {};
  const v = state.ok ? {} : (state.values ?? {});
  const f = (k: string) => (e[k] ? { 'aria-invalid': true as const, 'aria-describedby': `dc-${k}-error` } : {});

  return (
    <form ref={ref} action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div>
        <label className="label" htmlFor="dc-code">
          Code
        </label>
        <input id="dc-code" name="code" defaultValue={v.code} maxLength={32} placeholder="e.g. AUTUMN15" className="field tabular uppercase placeholder:normal-case" autoComplete="off" {...f('code')} />
        <FieldError id="dc-code-error" message={e.code} />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="label">Type</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ['percent', 'Percentage'],
            ['fixed', 'Fixed amount'],
            ['shipping', 'Free delivery'],
          ].map(([id, label]) => (
            <label key={id} className="opt cursor-pointer px-4 text-[13px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink">
              <input type="radio" name="type" value={id} checked={type === id} onChange={() => setType(id!)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {type !== 'shipping' ? (
        <div>
          <label className="label" htmlFor="dc-value">
            {type === 'percent' ? 'Percentage off' : 'Amount off'}
          </label>
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-graphite">
              {type === 'percent' ? '%' : '৳'}
            </span>
            <input id="dc-value" name="value" defaultValue={v.value} inputMode="decimal" className="field tabular pl-8" {...f('value')} />
          </div>
          <FieldError id="dc-value-error" message={e.value} />
        </div>
      ) : (
        <input type="hidden" name="value" value="0" />
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="dc-min">
            Minimum spend
          </label>
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-graphite">
              $
            </span>
            <input id="dc-min" name="minSubtotal" defaultValue={v.minSubtotal} inputMode="decimal" placeholder="0" className="field tabular pl-7" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="dc-limit">
            Usage limit
          </label>
          <input id="dc-limit" name="usageLimit" defaultValue={v.usageLimit} type="number" min={1} inputMode="numeric" placeholder="No limit" className="field tabular" {...f('usageLimit')} />
          <FieldError id="dc-usageLimit-error" message={e.usageLimit} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="dc-start">
            Starts
          </label>
          <input id="dc-start" name="startsAt" type="date" defaultValue={v.startsAt} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="dc-end">
            Ends
          </label>
          <input id="dc-end" name="endsAt" type="date" defaultValue={v.endsAt} className="field" {...f('endsAt')} />
          <FieldError id="dc-endsAt-error" message={e.endsAt} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="dc-desc">
          Internal note <span className="font-normal text-graphite">(optional)</span>
        </label>
        <input id="dc-desc" name="description" defaultValue={v.description} maxLength={120} placeholder="e.g. Newsletter welcome offer" className="field" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? 'Creating…' : 'Create code'}
      </button>
    </form>
  );
}

export function DiscountRowActions({ id, active, code }: { id: string; active: boolean; code: string }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  return (
    <span className="flex items-center justify-end gap-3" aria-busy={pending}>
      <label className="flex items-center gap-2 text-[12px] text-graphite">
        <span className="sr-only">{code} active</span>
        <input type="checkbox" role="switch" className="switch" checked={active} disabled={pending} onChange={() => start(() => toggleDiscount(id))} />
      </label>
      {confirm ? (
        <>
          <button type="button" disabled={pending} onClick={() => start(() => deleteDiscount(id))} className="btn btn-danger btn-sm">
            Delete
          </button>
          <button type="button" onClick={() => setConfirm(false)} className="btn btn-quiet btn-sm">
            Keep
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="btn btn-quiet btn-sm" aria-label={`Delete ${code}`}>
          Delete
        </button>
      )}
    </span>
  );
}
