'use client';

import { useActionState, useTransition } from 'react';
import { changePassword, deleteAddress, makeDefaultAddress, saveAddress, updateDetails } from '@/actions/account';
import { FieldError, FormMessage } from '@/components/ui';
import { DIVISIONS, formatBdMobile } from '@/lib/bd';
import type { FormState } from '@/lib/validation';

type Address = { id: string; name: string; line1: string; line2: string; city: string; region: string; postcode: string; country: string; phone: string; isDefault: boolean };

export function AddressForm({ address }: { address?: Address }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAddress.bind(null, address?.id ?? null), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const val = (k: keyof Address) => v[k] ?? (address ? (k === 'phone' ? formatBdMobile(address.phone) : String(address[k])) : '');
  const field = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, optional = false) => (
    <div>
      <label className="label" htmlFor={`ad-${k}`}>
        {label} {optional ? <span className="font-normal text-graphite">(optional)</span> : null}
      </label>
      <input
        id={`ad-${k}`}
        name={k}
        type="text"
        defaultValue={val(k as keyof Address)}
        className="field"
        aria-invalid={e[k] ? true : undefined}
        aria-describedby={e[k] ? `ad-${k}-error` : undefined}
        {...props}
      />
      <FieldError id={`ad-${k}-error`} message={e[k]} />
    </div>
  );
  return (
    <form action={action} className="flex max-w-[640px] flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {field('name', 'Full name', { autoComplete: 'name' })}
        {field('phone', 'Mobile number', { autoComplete: 'tel-national', type: 'tel', inputMode: 'tel', placeholder: '01712-345678' })}
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ad-region">
            District
          </label>
          <select
            id="ad-region"
            name="region"
            autoComplete="address-level1"
            defaultValue={val('region')}
            className="field"
            aria-invalid={e.region ? true : undefined}
            aria-describedby={e.region ? 'ad-region-error' : undefined}
          >
            <option value="" disabled>
              Choose a district
            </option>
            {DIVISIONS.map((d) => (
              <optgroup key={d.name} label={`${d.name} division`}>
                {d.districts.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <FieldError id="ad-region-error" message={e.region} />
        </div>
        {field('city', 'Area or thana', { autoComplete: 'address-level2', placeholder: 'Gulshan, Dhanmondi, Agrabad…' })}
      </div>
      {field('line1', 'Address', { autoComplete: 'address-line1', placeholder: 'House, road, block or sector' })}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {field('line2', 'Landmark', { autoComplete: 'address-line2', placeholder: 'Near…' }, true)}
        {field('postcode', 'Postcode', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 4 }, true)}
      </div>
      <label className="check pt-0">
        <input type="checkbox" name="isDefault" defaultChecked={address?.isDefault} />
        <span>Use as my default address</span>
      </label>
      <div className="flex gap-2 pt-2">
        <button type="submit" disabled={pending} className="btn btn-primary max-md:h-[52px] max-md:w-full">
          {pending ? 'Saving…' : 'Save address'}
        </button>
      </div>
    </form>
  );
}

export function AddressActions({ id, isDefault }: { id: string; isDefault: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-5 text-[12px]" aria-busy={pending}>
      {!isDefault ? (
        <button type="button" disabled={pending} onClick={() => start(() => makeDefaultAddress(id))} className="min-h-11 underline underline-offset-4">
          Make default
        </button>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm('Remove this address?')) start(() => deleteAddress(id));
        }}
        className="min-h-11 underline underline-offset-4"
      >
        Remove
      </button>
    </div>
  );
}

export function DetailsForm({ name, email, newsletter }: { name: string; email: string; newsletter: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateDetails, {});
  return (
    <form action={action} className="flex max-w-[520px] flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <div>
        <label className="label" htmlFor="dt-name">
          Full name
        </label>
        <input id="dt-name" name="name" type="text" autoComplete="name" defaultValue={name} className="field" aria-invalid={state.errors?.name ? true : undefined} />
        <FieldError id="dt-name-error" message={state.errors?.name} />
      </div>
      <div>
        <label className="label" htmlFor="dt-email">
          Email
        </label>
        <input id="dt-email" type="email" value={email} disabled className="field" aria-describedby="dt-email-help" />
        <p id="dt-email-help" className="help">
          To change your email, contact client care so we can verify it’s you.
        </p>
      </div>
      <label className="check pt-0">
        <input type="checkbox" name="newsletter" defaultChecked={newsletter} />
        <span>Email me about new collections, restocks and private sales</span>
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary self-start max-md:h-[52px] max-md:self-stretch">
        {pending ? 'Saving…' : 'Save details'}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});
  return (
    <form action={action} className="flex max-w-[520px] flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <div>
        <label className="label" htmlFor="pw-current">
          Current password
        </label>
        <input id="pw-current" name="current" type="password" autoComplete="current-password" className="field" aria-invalid={state.errors?.current ? true : undefined} />
        <FieldError id="pw-current-error" message={state.errors?.current} />
      </div>
      <div>
        <label className="label" htmlFor="pw-new">
          New password
        </label>
        <input id="pw-new" name="password" type="password" autoComplete="new-password" className="field" aria-invalid={state.errors?.password ? true : undefined} aria-describedby="pw-new-help" />
        {state.errors?.password ? (
          <FieldError id="pw-new-help" message={state.errors.password} />
        ) : (
          <p id="pw-new-help" className="help">
            At least 10 characters. Changing it signs you out on other devices.
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className="btn btn-secondary self-start max-md:h-[52px] max-md:self-stretch">
        {pending ? 'Updating…' : 'Change password'}
      </button>
    </form>
  );
}
