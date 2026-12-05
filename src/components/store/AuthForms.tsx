'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { login, register } from '@/actions/auth';
import { FieldError } from '@/components/ui';
import type { FormState } from '@/lib/validation';

function PasswordField({ id, name, label, autoComplete, error, help }: { id: string; name: string; label: string; autoComplete: string; error?: string; help?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="label" htmlFor={id}>
          {label}
        </label>
        <button type="button" onClick={() => setShow((s) => !s)} className="text-[12px] underline underline-offset-4" aria-controls={id}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      <input
        id={id}
        name={name}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined}
      />
      {error ? (
        <FieldError id={`${id}-error`} message={error} />
      ) : help ? (
        <p id={`${id}-help`} className="help">
          {help}
        </p>
      ) : null}
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.message ? (
        <p role="alert" className="notice notice-error">
          {state.message}
        </p>
      ) : null}
      <div>
        <label className="label" htmlFor="li-email">
          Email
        </label>
        <input
          id="li-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
          className="field"
          aria-invalid={e.email ? true : undefined}
          aria-describedby={e.email ? 'li-email-error' : undefined}
        />
        <FieldError id="li-email-error" message={e.email} />
      </div>
      <PasswordField id="li-password" name="password" label="Password" autoComplete="current-password" error={e.password} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg mt-2">
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-[12px] text-graphite">
        Forgotten your password?{' '}
        <Link href="/help#contact" className="text-ink underline underline-offset-4">
          Contact client care
        </Link>{' '}
        and we’ll help you reset it.
      </p>
    </form>
  );
}

export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(register, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.message ? (
        <p role="alert" className="notice notice-error">
          {state.message}
        </p>
      ) : null}
      <div>
        <label className="label" htmlFor="rg-name">
          Full name
        </label>
        <input
          id="rg-name"
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={state.values?.name}
          className="field"
          aria-invalid={e.name ? true : undefined}
          aria-describedby={e.name ? 'rg-name-error' : undefined}
        />
        <FieldError id="rg-name-error" message={e.name} />
      </div>
      <div>
        <label className="label" htmlFor="rg-email">
          Email
        </label>
        <input
          id="rg-email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
          className="field"
          aria-invalid={e.email ? true : undefined}
          aria-describedby={e.email ? 'rg-email-error' : undefined}
        />
        <FieldError id="rg-email-error" message={e.email} />
      </div>
      <PasswordField id="rg-password" name="password" label="Password" autoComplete="new-password" error={e.password} help="At least 10 characters. A short phrase is easy to remember and hard to guess." />
      <div className="hidden" aria-hidden="true">
        <label htmlFor="rg-company">Company</label>
        <input id="rg-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="check pt-0 text-[13px] text-body">
        <input type="checkbox" name="newsletter" />
        <span>Email me about new collections, restocks and private sales</span>
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary btn-lg mt-2">
        {pending ? 'Creating your account…' : 'Create account'}
      </button>
      <p className="text-[12px] leading-relaxed text-graphite">
        By creating an account you agree to our{' '}
        <Link href="/help#terms" className="text-ink underline underline-offset-4">
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/help#privacy" className="text-ink underline underline-offset-4">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
