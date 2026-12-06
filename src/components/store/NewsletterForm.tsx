'use client';

import { useActionState } from 'react';
import { subscribe } from '@/actions/engage';
import type { FormState } from '@/lib/validation';

/** The footer's sign-up: a rounded field on the dark footer with the pill button inside it. */
export function NewsletterForm({ source = 'footer' }: { source?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribe, {});
  const error = state.errors?.email ?? (!state.ok ? state.message : undefined);

  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <h2 className="text-[20px] tracking-[-0.015em]">The Elysium list</h2>
      <p className="text-[14px] leading-relaxed text-ash">Be first to new collections, restocks and private sales.</p>
      {state.ok ? (
        <p role="status" className="mt-3 rounded-control bg-[#1F1F1F] px-5 py-4 text-[14px] leading-relaxed">
          {state.message}
        </p>
      ) : (
        <>
          <label htmlFor={`nl-${source}`} className="sr-only">
            Email address
          </label>
          <div
            className={
              'mt-3 flex h-[52px] items-center rounded-full bg-[#1F1F1F] p-1 pl-5 transition-shadow has-[input:focus]:ring-2 has-[input:focus]:ring-[#8C8C8C]' +
              (error ? ' ring-2 ring-[#F2B8B5]' : '')
            }
          >
            <input
              id={`nl-${source}`}
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Your email address"
              defaultValue={state.values?.email}
              aria-invalid={error ? true : undefined}
              aria-describedby={`nl-${source}-${error ? 'error' : 'note'}`}
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-paper outline-none"
            />
            <input type="hidden" name="source" value={source} />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            <button type="submit" disabled={pending} className="btn btn-inverse h-11 shrink-0 px-5 disabled:bg-[#D6D6D6]">
              {pending ? 'Joining…' : 'Subscribe'}
            </button>
          </div>
          {error ? (
            <p id={`nl-${source}-error`} role="alert" className="pl-5 text-[12px] text-[#F2B8B5]">
              {error}
            </p>
          ) : (
            <p id={`nl-${source}-note`} className="pl-5 text-[12px] text-ash">
              Unsubscribe any time. We never share your address.
            </p>
          )}
        </>
      )}
    </form>
  );
}
