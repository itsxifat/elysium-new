'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { applyDiscount, removeDiscount, removeLine, setLineQuantity, toggleSaved, type DiscountState } from '@/actions/cart';
import { MinusIcon, PlusIcon } from '@/components/icons';
import { cn } from '@/lib/utils';
import { onScrollFrame } from './scroll';
import { refreshSession } from './session';

export function LineControls({ id, name, quantity, max, saved }: { id: string; name: string; quantity: number; max: number; saved: boolean }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      await refreshSession();
    });

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:gap-x-6', pending && 'opacity-60')} aria-busy={pending}>
      {!saved ? (
        <div role="group" aria-label={`Quantity for ${name}`} className="flex items-center overflow-hidden rounded-full border border-line">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setLineQuantity(id, quantity - 1))}
            aria-label={quantity === 1 ? `Remove ${name}` : 'Decrease quantity'}
            className="icon-btn"
          >
            <MinusIcon />
          </button>
          <span aria-live="polite" className="tabular min-w-7 text-center text-[14px]">
            {quantity}
          </span>
          <button
            type="button"
            disabled={pending || quantity >= max}
            onClick={() => run(() => setLineQuantity(id, quantity + 1))}
            aria-label="Increase quantity"
            className="icon-btn disabled:text-ash"
          >
            <PlusIcon />
          </button>
        </div>
      ) : (
        <span />
      )}
      <div className="flex gap-4 text-[12px] md:gap-6">
        <button type="button" disabled={pending} onClick={() => run(() => toggleSaved(id))} className="min-h-11 underline underline-offset-4">
          {saved ? 'Move to bag' : 'Save for later'}
        </button>
        <button type="button" disabled={pending} onClick={() => run(() => removeLine(id))} className="min-h-11 underline underline-offset-4">
          Remove
        </button>
      </div>
    </div>
  );
}

export function PromoForm({ applied }: { applied: { code: string; label: string; error: string | null } | null }) {
  const [state, action, pending] = useActionState<DiscountState, FormData>(applyDiscount, {});
  const [removing, start] = useTransition();

  if (applied && !applied.error) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-control bg-paper px-3.5 py-2.5 text-[13px]">
        <span>
          <span className="font-medium">{applied.code}</span>
          <span className="text-graphite"> · {applied.label}</span>
        </span>
        <button type="button" disabled={removing} onClick={() => start(() => removeDiscount())} className="min-h-8 text-[12px] underline underline-offset-4">
          Remove
        </button>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2" noValidate>
      <label htmlFor="promo" className="text-[12px] font-medium">
        Promo code
      </label>
      <div className="flex gap-2">
        <input
          id="promo"
          name="code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={32}
          defaultValue={applied?.code}
          placeholder="Enter code"
          aria-invalid={!!(state.message && !state.ok) || !!applied?.error}
          aria-describedby="promo-msg"
          className="field h-11 min-w-0 flex-1 text-[13px] uppercase placeholder:normal-case"
        />
        <button type="submit" disabled={pending} className="btn btn-secondary h-11 px-[18px] text-[12px]">
          {pending ? 'Applying…' : 'Apply'}
        </button>
      </div>
      <p id="promo-msg" role={state.message ? 'alert' : undefined} className={cn('text-[12px]', state.ok ? 'text-positive' : 'text-critical')}>
        {state.message ?? applied?.error ?? ''}
      </p>
    </form>
  );
}

/**
 * Phones: the total and the way to checkout wait at the bottom of the screen while you look over
 * the bag, and step aside once the order summary's own checkout button scrolls into view.
 */
export function StickyCheckout({ total, label, target }: { total: string; label: string; target: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    return onScrollFrame(() => setShow(el.getBoundingClientRect().top > window.innerHeight));
  }, [target]);
  return (
    <div
      aria-hidden={!show}
      inert={!show}
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 bg-paper/95 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgb(17_17_17/0.07)] backdrop-blur-md transition-transform duration-200 md:hidden',
        show ? 'translate-y-0' : 'translate-y-full',
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-graphite">{label}</p>
        <p className="tabular text-[17px] font-medium tracking-[-0.01em]">{total}</p>
      </div>
      <Link href="/checkout" className="btn btn-primary px-7">
        Checkout
      </Link>
    </div>
  );
}
