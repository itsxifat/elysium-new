'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import {
  deleteRule,
  moveRule,
  previewRoute,
  saveCourierAccount,
  saveRoutingSettings,
  saveRule,
  syncAllShipments,
  testCourier,
  toggleRule,
} from '@/actions/admin-couriers';
import { CopyIcon, RefreshIcon } from '@/components/icons';
import { Chip, FieldError, FormMessage } from '@/components/ui';
import { DIVISIONS, DISTRICTS } from '@/lib/bd';
import {
  API_FIELDS,
  COURIERS,
  COURIER_LABELS,
  COURIER_SWATCH,
  HAS_SANDBOX,
  NEEDS_STORE,
  PANEL_FIELDS,
  ROUTE_ZONES,
  type Courier,
  type CredentialField,
  type SplitShare,
} from '@/lib/courier-meta';
import { CURRENCY_SYMBOL, centsToInput } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { FormState } from '@/lib/validation';

// ---------------------------------------------------------------- small pieces

/**
 * Submits through a transition instead of the form's action attribute, so a refused save keeps
 * everything typed (React resets a form after an action submit).
 */
function keepOnSubmit(run: (fd: FormData) => void, start: (cb: () => void) => void) {
  return (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    start(() => run(fd));
  };
}

/** A read-only value with a copy button (webhook URLs). */
function CopyField({ id, value, label }: { id: string; value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="flex gap-2">
        <input id={id} readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="field field-sm min-w-0 flex-1 font-mono text-[12px]" />
        <button
          type="button"
          className="btn btn-secondary btn-sm shrink-0"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setDone(true);
              setTimeout(() => setDone(false), 2000);
            } catch {
              document.getElementById(id)?.focus();
            }
          }}
        >
          <CopyIcon />
          <span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </div>
  );
}

/** A thin stacked bar of courier shares, each segment labelled in the legend beside it. */
export function SplitBar({ split, className }: { split: SplitShare[]; className?: string }) {
  const sum = split.reduce((n, s) => n + s.share, 0) || 1;
  return (
    <span aria-hidden="true" className={cn('flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-mist', className)}>
      {split.map((s) => (
        <span key={s.courier} className={cn('h-full first:rounded-l-full last:rounded-r-full', COURIER_SWATCH[s.courier])} style={{ width: `${(s.share / sum) * 100}%` }} />
      ))}
    </span>
  );
}

export function SplitLegend({ split }: { split: SplitShare[] }) {
  const sum = split.reduce((n, s) => n + s.share, 0) || 1;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
      {split.map((s) => (
        <span key={s.courier} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', COURIER_SWATCH[s.courier])} />
          <span className="tabular font-medium">{Math.round((s.share / sum) * 100)}%</span>
          {COURIER_LABELS[s.courier]}
        </span>
      ))}
    </span>
  );
}

function ToggleRow({ name, label, note, defaultChecked, error }: { name: string; label: string; note: string; defaultChecked: boolean; error?: string }) {
  return (
    <div>
      <label className="flex items-center justify-between gap-4">
        <span className="flex flex-col gap-0.5">
          <span className="text-[13px] font-medium">{label}</span>
          <span className="text-[12px] text-graphite">{note}</span>
        </span>
        <input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} className="switch" aria-invalid={error ? true : undefined} />
      </label>
      <FieldError id={`${name}-error`} message={error} />
    </div>
  );
}

/** Empties password fields after a successful save, so a saved key never sits in the page. */
function useClearSecrets(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((i) => (i.value = ''));
  }, [state]);
  return ref;
}

// ---------------------------------------------------------------- courier accounts

export type AccountView = {
  provider: Courier;
  enabled: boolean;
  sandbox: boolean;
  storeId: string;
  stores: { id: string; name: string }[];
  values: Record<string, string>;
  saved: Record<string, boolean>;
  hasApi: boolean;
  hasPanel: boolean;
  checkOk: boolean | null;
  checkMessage: string;
  checked: string;
  webhookUrl: string;
};

function CredentialInput({ f, provider, value, saved, error }: { f: CredentialField; provider: Courier; value: string; saved: boolean; error?: string }) {
  const id = `${provider}-${f.key}`;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {f.label}
      </label>
      <input
        id={id}
        name={f.key}
        type={f.secret ? 'password' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text'}
        defaultValue={f.secret ? '' : value}
        placeholder={f.secret && saved ? 'Saved. Leave blank to keep it' : undefined}
        autoComplete={f.secret ? 'new-password' : 'off'}
        spellCheck={false}
        className="field field-sm font-mono text-[13px] max-md:text-[16px]"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

const WEBHOOK_HELP: Record<Courier, string> = {
  steadfast: 'In the Steadfast panel, open Settings → Webhook, paste this URL as the callback URL and save. Steadfast then reports every status change here.',
  pathao: 'In the Pathao merchant panel, open Developer API → Webhook, paste this URL and tick the order events. Any secret it asks for can be the last part of this URL.',
  carrybee: 'In the CarryBee panel, open Developers → Webhook, paste this URL and set the integration header secret to the last part of this URL.',
};

export function CourierAccountCard({ a }: { a: AccountView }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCourierAccount.bind(null, a.provider), {});
  const [testing, startTest] = useTransition();
  const [, startSave] = useTransition();
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const formRef = useClearSecrets(state);
  const e = state.errors ?? {};
  const label = COURIER_LABELS[a.provider];
  const status = !a.hasApi ? 'Not connected' : a.enabled ? 'On' : 'Off';

  return (
    <section className="card flex min-w-0 flex-col" aria-labelledby={`courier-${a.provider}`}>
      <div className="card-head">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={`courier-${a.provider}`} className="card-title">
            {label}
          </h2>
          <span className={cn('flex items-center gap-1.5 text-[12px]', a.checkOk === false ? 'text-critical' : 'text-graphite')}>
            {a.hasApi ? <span aria-hidden="true" className={cn('h-1.5 w-1.5 shrink-0 rounded-full', a.checkOk ? 'bg-positive' : a.checkOk === false ? 'bg-critical' : 'bg-field')} /> : null}
            <span className="min-w-0">{a.hasApi ? (a.checkMessage ? `${a.checkMessage}${a.checked ? ` · ${a.checked}` : ''}` : 'Not tested yet') : 'Add the API keys to start booking'}</span>
          </span>
        </div>
        <Chip tone={status === 'On' ? 'ink' : 'outline'}>{status}</Chip>
      </div>
      <form ref={formRef} onSubmit={keepOnSubmit(action, startSave)} className="card-pad flex flex-1 flex-col gap-5" noValidate autoComplete="off">
        <FormMessage state={state} />
        <ToggleRow name="enabled" label={`Book parcels with ${label}`} note="Routing rules can send orders here while this is on" defaultChecked={a.enabled} error={e.enabled} />
        {HAS_SANDBOX[a.provider] ? <ToggleRow name="sandbox" label="Sandbox account" note={`Use ${label}’s test system: no real parcels`} defaultChecked={a.sandbox} /> : null}
        {NEEDS_STORE[a.provider] ? (
          a.stores.length ? (
            <div>
              <label className="label" htmlFor={`${a.provider}-store`}>
                Pickup store
              </label>
              <select id={`${a.provider}-store`} name="storeId" defaultValue={a.storeId} className="field field-sm">
                {!a.storeId ? <option value="">Choose a store</option> : null}
                {a.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <p className="help">Where {label} collects parcels from.</p>
            </div>
          ) : (
            <p className="text-[12px] text-graphite">Your {label} pickup stores appear here once the connection test passes.</p>
          )
        ) : null}

        <div>
          <details className="disclosure" open={!a.hasApi}>
            <summary>API keys</summary>
            <div className="flex flex-col gap-4 pb-5">
              {API_FIELDS[a.provider].map((f) => (
                <CredentialInput key={f.key} f={f} provider={a.provider} value={a.values[f.key] ?? ''} saved={Boolean(a.saved[f.key])} error={e[f.key]} />
              ))}
            </div>
          </details>
          <details className="disclosure">
            <summary>
              <span className="flex items-center gap-2">
                Fraud check
                <span className="text-[12px] font-normal text-graphite">{a.hasPanel ? 'Ready' : 'Off'}</span>
              </span>
            </summary>
            <div className="flex flex-col gap-4 pb-5">
              {PANEL_FIELDS[a.provider].length ? (
                <>
                  <p className="text-[12px] leading-relaxed text-graphite">
                    {label} shows a customer’s record with every merchant only in its merchant panel, so the check signs in there with this login. It’s stored encrypted
                    and used for nothing else.
                    {a.provider === 'steadfast' ? ' Accounts with the fraud-check API use the API keys first.' : ''}
                  </p>
                  {PANEL_FIELDS[a.provider].map((f) => (
                    <CredentialInput key={f.key} f={f} provider={a.provider} value={a.values[f.key] ?? ''} saved={Boolean(a.saved[f.key])} error={e[f.key]} />
                  ))}
                  {a.hasPanel ? (
                    <label className="check pt-0 text-[13px]">
                      <input type="checkbox" name="clearPanel" />
                      Remove this login
                    </label>
                  ) : null}
                </>
              ) : (
                <p className="text-[12px] leading-relaxed text-graphite">Pathao’s fraud check uses the merchant login above, so it’s ready as soon as Pathao is connected.</p>
              )}
            </div>
          </details>
          <details className="disclosure">
            <summary>Status updates</summary>
            <div className="flex flex-col gap-3 pb-5">
              <CopyField id={`${a.provider}-webhook`} label="Webhook URL" value={a.webhookUrl} />
              <p className="text-[12px] leading-relaxed text-graphite">
                {WEBHOOK_HELP[a.provider]} Without it, statuses still update every 15 minutes while someone has the admin open.
              </p>
            </div>
          </details>
        </div>

        {test ? (
          <p role="status" className={cn('notice', test.ok ? 'notice-success' : 'notice-error')}>
            {test.message}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2">
          <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
            {pending ? 'Saving…' : 'Save'}
          </button>
          {a.hasApi ? (
            <button type="button" disabled={testing} onClick={() => startTest(async () => setTest(await testCourier(a.provider)))} className="btn btn-secondary btn-sm">
              {testing ? 'Testing…' : 'Test connection'}
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- rules

export type RuleView = {
  id: string;
  name: string;
  enabled: boolean;
  zones: string[];
  districts: string[];
  payments: string[];
  methods: string[];
  minTotal: number | null;
  maxTotal: number | null;
  split: SplitShare[];
  summary: string;
  /** Set when an earlier rule takes every order this one could match. */
  shadowedBy: string;
  sent: { courier: Courier; count: number }[];
};

function Pill({ name, value, label, defaultChecked }: { name: string; value: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="opt h-10 rounded-full px-4 text-[13px]">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="sr-only" />
      {label}
    </label>
  );
}

function RuleForm({ rule, onDone }: { rule?: RuleView; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRule.bind(null, rule?.id ?? ''), {});
  const [, startSave] = useTransition();
  const [shares, setShares] = useState<Record<Courier, number>>(() => {
    const s = { steadfast: 0, pathao: 0, carrybee: 0 };
    for (const x of rule?.split ?? []) s[x.courier] = x.share;
    return s;
  });
  const [districts, setDistricts] = useState(rule?.districts.length ?? 0);
  const e = state.errors ?? {};
  const id = rule?.id ?? 'new';
  const sum = COURIERS.reduce((n, c) => n + (shares[c] || 0), 0);
  const live = COURIERS.filter((c) => shares[c] > 0).map((c) => ({ courier: c, share: shares[c] }));

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepOnSubmit(action, startSave)} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state.ok ? {} : state} />
      <div className="max-w-[420px]">
        <label className="label" htmlFor={`rule-${id}-name`}>
          Rule name
        </label>
        <input id={`rule-${id}-name`} name="name" defaultValue={rule?.name} maxLength={60} placeholder="e.g. Inside Dhaka" className="field field-sm" aria-invalid={e.name ? true : undefined} />
        <FieldError id={`rule-${id}-name-error`} message={e.name} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="label">Orders this rule takes</legend>
        <p className="-mt-1 text-[12px] text-graphite">Leave a group empty to match everything in it.</p>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-[12px] text-graphite max-sm:w-full">Delivery area</span>
            {ROUTE_ZONES.map((z) => (
              <Pill key={z.id} name="zones" value={z.id} label={z.label} defaultChecked={rule?.zones.includes(z.id) ?? false} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-[12px] text-graphite max-sm:w-full">Payment</span>
            <Pill name="payments" value="cod" label="Cash on delivery" defaultChecked={rule?.payments.includes('cod') ?? false} />
            <Pill name="payments" value="prepaid" label="Paid online" defaultChecked={rule?.payments.includes('prepaid') ?? false} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-[12px] text-graphite max-sm:w-full">Delivery</span>
            <Pill name="methods" value="standard" label="Standard" defaultChecked={rule?.methods.includes('standard') ?? false} />
            <Pill name="methods" value="express" label="Express" defaultChecked={rule?.methods.includes('express') ?? false} />
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <span className="w-24 pt-2.5 text-[12px] text-graphite max-sm:w-full max-sm:pt-0">Order value</span>
            <div className="flex flex-wrap gap-3">
              {(['minTotal', 'maxTotal'] as const).map((k) => (
                <div key={k} className="w-[150px]">
                  <label className="sr-only" htmlFor={`rule-${id}-${k}`}>
                    {k === 'minTotal' ? 'From' : 'Up to'}
                  </label>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-graphite">
                      {k === 'minTotal' ? 'From' : 'Up to'} {CURRENCY_SYMBOL}
                    </span>
                    <input
                      id={`rule-${id}-${k}`}
                      name={k}
                      inputMode="decimal"
                      defaultValue={rule?.[k] != null ? centsToInput(rule[k]) : ''}
                      className={cn('field field-sm tabular', k === 'minTotal' ? 'pl-[64px]' : 'pl-[70px]')}
                      aria-invalid={e[k] ? true : undefined}
                    />
                  </div>
                  <FieldError id={`rule-${id}-${k}-error`} message={e[k]} />
                </div>
              ))}
            </div>
          </div>
          <details className="rounded-control bg-faint px-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[13px] font-medium [&::-webkit-details-marker]:hidden">
              Only certain districts
              <span className="text-[12px] font-normal text-graphite">{districts ? `${districts} chosen` : 'Any district'}</span>
            </summary>
            <div
              className="flex flex-col gap-4 pb-4"
              onChange={(ev) => setDistricts((ev.currentTarget as HTMLDivElement).querySelectorAll('input[name="districts"]:checked').length)}
            >
              {DIVISIONS.map((d) => (
                <fieldset key={d.name} className="flex flex-col gap-1">
                  <legend className="pb-1 text-[12px] text-graphite">{d.name} division</legend>
                  <div className="flex flex-wrap gap-x-5">
                    {d.districts.map((x) => (
                      <label key={x} className="check min-h-9 pt-2 text-[13px]">
                        <input type="checkbox" name="districts" value={x} defaultChecked={rule?.districts.includes(x)} />
                        {x}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </details>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="label">Courier share</legend>
        <p className="-mt-1 text-[12px] text-graphite">
          One courier at 100% takes every matching order. Split it, say 60 and 40, and orders alternate so each courier gets exactly its share.
        </p>
        <div className="flex flex-wrap gap-3">
          {COURIERS.map((c) => (
            <div key={c} className="w-[150px]">
              <label className="label flex items-center gap-1.5" htmlFor={`rule-${id}-${c}`}>
                <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', COURIER_SWATCH[c])} />
                {COURIER_LABELS[c]}
              </label>
              <div className="relative">
                <input
                  id={`rule-${id}-${c}`}
                  name={`share_${c}`}
                  inputMode="numeric"
                  value={shares[c] ? String(shares[c]) : ''}
                  placeholder="0"
                  onChange={(ev) => setShares((s) => ({ ...s, [c]: Math.min(100, Number.parseInt(ev.target.value.replace(/\D/g, ''), 10) || 0) }))}
                  className="field field-sm tabular pr-8"
                  aria-describedby={`rule-${id}-split-sum`}
                />
                <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-graphite">
                  %
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="flex max-w-[480px] flex-col gap-2">
          <SplitBar split={live.length ? live : []} />
          <span id={`rule-${id}-split-sum`} className={cn('tabular text-[12px]', sum === 100 ? 'text-graphite' : 'text-attention')}>
            {sum === 100 ? 'Adds up to 100%' : `Adds up to ${sum}%: make it 100%`}
          </span>
        </div>
        <FieldError id={`rule-${id}-split-error`} message={e.split} />
      </fieldset>

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
          {pending ? 'Saving…' : rule ? 'Save rule' : 'Add rule'}
        </button>
        <button type="button" onClick={onDone} className="btn btn-quiet btn-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

function RuleRow({ rule, index, count }: { rule: RuleView; index: number; count: number }) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <li className="flex flex-col gap-5 border-b border-hairline px-6 py-5 last:border-b-0 max-md:px-[18px]" aria-busy={pending}>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-mist text-[12px] font-medium" aria-label={`Rule ${index + 1}`}>
          {index + 1}
        </span>
        <div className={cn('flex min-w-0 flex-[1_1_240px] flex-col gap-1', !rule.enabled && 'opacity-55')}>
          <span className="text-[14px] font-medium">{rule.name}</span>
          <span className="text-[12px] leading-relaxed text-graphite">{rule.summary}</span>
          {rule.shadowedBy ? <span className="text-[12px] leading-relaxed text-attention">{rule.shadowedBy}</span> : null}
        </div>
        <div className={cn('flex min-w-[200px] flex-[1_1_240px] flex-col gap-2', !rule.enabled && 'opacity-55')}>
          <SplitBar split={rule.split} />
          <SplitLegend split={rule.split} />
          {rule.split.length > 1 && rule.sent.some((s) => s.count) ? (
            <span className="tabular text-[11px] text-graphite">Sent so far: {rule.sent.map((s) => `${s.count} ${COURIER_LABELS[s.courier]}`).join(', ')}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1 max-md:w-full max-md:justify-end">
          <label className="mr-2 flex items-center gap-2 text-[12px] text-graphite">
            <span className="sr-only">Rule {rule.name} </span>
            {rule.enabled ? 'On' : 'Off'}
            <input type="checkbox" role="switch" className="switch" checked={rule.enabled} disabled={pending} onChange={(ev) => start(() => toggleRule(rule.id, ev.target.checked))} />
          </label>
          <button type="button" className="icon-btn h-9 w-9" aria-label={`Move ${rule.name} up`} disabled={pending || index === 0} onClick={() => start(() => moveRule(rule.id, 'up'))}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
              <path d="M3 8.5L7 4.5l4 4" />
            </svg>
          </button>
          <button type="button" className="icon-btn h-9 w-9" aria-label={`Move ${rule.name} down`} disabled={pending || index === count - 1} onClick={() => start(() => moveRule(rule.id, 'down'))}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
              <path d="M3 5.5l4 4 4-4" />
            </svg>
          </button>
          <button type="button" className="btn btn-quiet btn-sm" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
            Edit
          </button>
          {confirm ? (
            <span className="flex items-center gap-1" role="group" aria-label="Confirm delete">
              <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(() => deleteRule(rule.id))}>
                Delete
              </button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirm(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirm(true)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {editing ? (
        <div className="rounded-card bg-faint p-6 max-md:p-4">
          <RuleForm rule={rule} onDone={() => setEditing(false)} />
        </div>
      ) : null}
    </li>
  );
}

export function RulesEditor({ rules, ready }: { rules: RuleView[]; ready: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <section className="card min-w-0" aria-labelledby="rules-title">
      <div className="card-head">
        <div className="flex flex-col gap-1">
          <h2 id="rules-title" className="card-title">
            Routing rules
          </h2>
          <span className="text-[12px] text-graphite">Checked from the top. The first rule an order matches decides its courier.</span>
        </div>
        {!adding ? (
          <button type="button" onClick={() => setAdding(true)} className="btn btn-secondary btn-sm">
            Add rule
          </button>
        ) : null}
      </div>
      {adding ? (
        <div className="border-b border-hairline px-6 py-6 max-md:px-[18px]">
          <RuleForm onDone={() => setAdding(false)} />
        </div>
      ) : null}
      {rules.length ? (
        <ol>
          {rules.map((r, i) => (
            <RuleRow key={r.id} rule={r} index={i} count={rules.length} />
          ))}
        </ol>
      ) : !adding ? (
        <p className="px-6 py-10 text-center text-[13px] leading-relaxed text-graphite">
          {ready ? 'No rules yet, so every order goes to the default courier below.' : 'Connect a courier first, then add rules such as Inside Dhaka → Pathao, Outside Dhaka → Steadfast.'}
        </p>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- routing settings and tester

export type RoutingView = { fallback: string; suburbDistricts: string[]; suburbAreas: string[]; pieceGrams: number; hasBdKey: boolean; enabled: Courier[] };

const SUBURB_CANDIDATES = (DIVISIONS.find((d) => d.name === 'Dhaka')?.districts ?? []).filter((d) => d !== 'Dhaka');

export function RoutingSettingsForm({ v }: { v: RoutingView }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRoutingSettings, {});
  const [, startSave] = useTransition();
  const formRef = useClearSecrets(state);
  const e = state.errors ?? {};
  return (
    <section className="card min-w-0" aria-labelledby="routing-settings">
      <div className="card-head">
        <div className="flex flex-col gap-1">
          <h2 id="routing-settings" className="card-title">
            Defaults and delivery areas
          </h2>
          <span className="text-[12px] text-graphite">What the rules mean by Dhaka suburbs, and where unmatched orders go.</span>
        </div>
      </div>
      <form ref={formRef} onSubmit={keepOnSubmit(action, startSave)} className="card-pad flex flex-col gap-6" noValidate>
        <FormMessage state={state} />
        <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
          <div>
            <label className="label" htmlFor="rt-fallback">
              Default courier
            </label>
            <select id="rt-fallback" name="fallback" defaultValue={v.fallback} className="field field-sm">
              <option value="">None: book unmatched orders by hand</option>
              {COURIERS.map((c) => (
                <option key={c} value={c}>
                  {COURIER_LABELS[c]}
                  {v.enabled.includes(c) ? '' : ' (off)'}
                </option>
              ))}
            </select>
            <p className="help">For orders no rule matches.</p>
          </div>
          <div>
            <label className="label" htmlFor="rt-grams">
              Weight per piece
            </label>
            <div className="relative">
              <input id="rt-grams" name="pieceGrams" inputMode="numeric" defaultValue={v.pieceGrams} className="field field-sm tabular pr-10" aria-invalid={e.pieceGrams ? true : undefined} />
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-graphite">
                g
              </span>
            </div>
            <FieldError id="rt-grams-error" message={e.pieceGrams} />
            <p className="help">Pathao and CarryBee price parcels by weight. A kurta folded in its bag is about 400 g.</p>
          </div>
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="label">Districts counted as Dhaka suburbs</legend>
          <div className="flex flex-wrap gap-2">
            {SUBURB_CANDIDATES.map((d) => (
              <Pill key={d} name="suburbDistricts" value={d} label={d} defaultChecked={v.suburbDistricts.includes(d)} />
            ))}
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="rt-areas">
            Areas inside Dhaka district counted as suburbs
          </label>
          <textarea
            id="rt-areas"
            name="suburbAreas"
            rows={4}
            defaultValue={v.suburbAreas.join(', ')}
            className="field text-[13px] max-md:text-[16px]"
            aria-invalid={e.suburbAreas ? true : undefined}
            aria-describedby="rt-areas-help"
          />
          <FieldError id="rt-areas-error" message={e.suburbAreas} />
          <p id="rt-areas-help" className="help">
            Separate with commas. Matched against the area or thana the customer types at checkout, so Savar also catches “Savar Cantonment”.
          </p>
        </div>
        <div className="max-w-[480px]">
          <label className="label" htmlFor="rt-bd">
            BD Courier API key <span className="font-normal text-graphite">(optional)</span>
          </label>
          <input
            id="rt-bd"
            name="bdCourierKey"
            type="password"
            autoComplete="new-password"
            placeholder={v.hasBdKey ? 'Saved. Leave blank to keep it' : ''}
            className="field field-sm font-mono text-[13px] max-md:text-[16px]"
            aria-describedby="rt-bd-help"
          />
          <p id="rt-bd-help" className="help">
            A paid lookup at bdcourier.com that adds RedX, Paperfly and others to the fraud check, and fills in any courier you haven’t signed in to.
          </p>
          {v.hasBdKey ? (
            <label className="check pt-2 text-[13px]">
              <input type="checkbox" name="clearBdCourier" />
              Remove the saved key
            </label>
          ) : null}
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary btn-sm self-start">
          {pending ? 'Saving…' : 'Save'}
        </button>
      </form>
    </section>
  );
}

export function RouteTester() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ courier: string; reason: string; zone: string } | null>(null);
  return (
    <section className="card min-w-0" aria-labelledby="route-test">
      <div className="card-head">
        <div className="flex flex-col gap-1">
          <h2 id="route-test" className="card-title">
            Try an order
          </h2>
          <span className="text-[12px] text-graphite">See which courier an order like this would get right now.</span>
        </div>
      </div>
      <form
        className="card-pad flex flex-col gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          start(async () =>
            setResult(
              await previewRoute({
                district: String(fd.get('district')),
                area: String(fd.get('area')),
                payment: String(fd.get('payment')),
                method: String(fd.get('method')),
                total: String(fd.get('total')),
              }),
            ),
          );
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="rt-district">
              District
            </label>
            <select id="rt-district" name="district" defaultValue="Dhaka" className="field field-sm">
              {DISTRICTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rt-area">
              Area or thana
            </label>
            <input id="rt-area" name="area" placeholder="e.g. Savar" className="field field-sm max-md:text-[16px]" />
          </div>
          <div>
            <label className="label" htmlFor="rt-payment">
              Payment
            </label>
            <select id="rt-payment" name="payment" className="field field-sm">
              <option value="cod">Cash on delivery</option>
              <option value="prepaid">Paid online</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rt-method">
              Delivery
            </label>
            <select id="rt-method" name="method" className="field field-sm">
              <option value="standard">Standard</option>
              <option value="express">Express</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="rt-total">
              Order total
            </label>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-graphite">
                {CURRENCY_SYMBOL}
              </span>
              <input id="rt-total" name="total" inputMode="decimal" defaultValue="2,500" className="field field-sm tabular pl-7 max-md:text-[16px]" />
            </div>
          </div>
        </div>
        <button type="submit" disabled={pending} className="btn btn-secondary btn-sm self-start">
          {pending ? 'Checking…' : 'Check'}
        </button>
        <div aria-live="polite">
          {result ? (
            <div className="flex flex-col gap-1 rounded-control bg-faint px-4 py-3">
              <span className="text-[15px] font-medium">{result.courier || 'Booked by hand'}</span>
              <span className="text-[12px] leading-relaxed text-graphite">
                {result.zone} · {result.reason}
              </span>
            </div>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export function SyncButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <span className="flex flex-wrap items-center gap-3">
      {msg ? (
        <span role="status" className={cn('text-[12px]', msg.ok ? 'text-graphite' : 'text-critical')}>
          {msg.message}
        </span>
      ) : null}
      <button type="button" disabled={pending} onClick={() => start(async () => setMsg(await syncAllShipments()))} className="btn btn-secondary h-10 text-[12px]">
        <RefreshIcon className={pending ? 'animate-spin' : undefined} />
        {pending ? 'Checking…' : 'Update statuses'}
      </button>
    </span>
  );
}
