'use client';

import { useActionState } from 'react';
import { subscribe } from '@/actions/engage';
import type { FormState } from '@/lib/validation';

export function NewsletterForm({ source = 'footer' }: { source?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribe, {});
  const error = state.errors?.email ?? (!state.ok ? state.message : undefined);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h2 className="text-[20px] tracking-[-0.015em]">The Elysium list</h2>
      <p className="text-[14px] leading-relaxed text-ash">Be first to new collections, restocks and private sales.</p>
      {state.ok ? (
        <p role="status" className="mt-2 border-b border-[#5C5C5C] pb-4 text-[15px]">
          {state.message}
        </p>
      ) : (
        <>
          <label htmlFor={`nl-${source}`} className="mt-2 text-[12px] text-ash">
            Email address
          </label>
          <div className="flex items-stretch border-b border-[#5C5C5C] focus-within:border-paper">
            <input
              id={`nl-${source}`}
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              defaultValue={state.values?.email}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `nl-${source}-error` : undefined}
              className="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-paper outline-none"
            />
            <input type="hidden" name="source" value={source} />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            <button type="submit" disabled={pending} className="h-12 pl-4 text-[13px] font-medium text-paper disabled:text-ash">
              {pending ? 'Subscribing…' : 'Subscribe'}
            </button>
          </div>
          {error ? (
            <p id={`nl-${source}-error`} role="alert" className="text-[12px] text-[#F2B8B5]">
              {error}
            </p>
          ) : (
            <p className="text-[12px] text-ash">Unsubscribe any time. We never share your address.</p>
          )}
        </>
      )}
    </form>
  );
}
