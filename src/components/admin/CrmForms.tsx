'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { addActivity, createTask, deleteTask, saveContact, setTaskDone } from '@/actions/admin-crm';
import { TrashIcon } from '@/components/icons';
import { FieldError, FormMessage } from '@/components/ui';
import { DIVISIONS } from '@/lib/bd';
import { cn } from '@/lib/utils';
import type { FormState } from '@/lib/validation';

const KINDS = [
  { id: 'call', label: 'Call' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'sms', label: 'SMS' },
  { id: 'email', label: 'Email' },
  { id: 'visit', label: 'Visit' },
  { id: 'note', label: 'Note' },
] as const;

/** Log what happened with a customer: a call, a WhatsApp chat, a studio visit or a note. */
export function ActivityForm({ contactId }: { contactId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addActivity.bind(null, contactId), {});
  const [kind, setKind] = useState<string>('call');
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setKind('call');
    }
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3" noValidate>
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="sr-only">What happened</legend>
        {KINDS.map((k) => (
          <label key={k.id} className={cn('flex h-8 cursor-pointer items-center border px-3 text-[12px] font-medium', kind === k.id ? 'border-ink bg-ink text-paper' : 'border-line hover:border-field')}>
            <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="sr-only" />
            {k.label}
          </label>
        ))}
      </fieldset>
      <label htmlFor="act-body" className="sr-only">
        What was said or agreed
      </label>
      <textarea
        id="act-body"
        name="body"
        rows={3}
        maxLength={2000}
        placeholder={kind === 'note' ? 'Add a note. Only your team can see it.' : 'What was said or agreed?'}
        className="field text-[13px]"
        aria-invalid={e.body ? true : undefined}
        aria-describedby={e.body ? 'act-body-error' : undefined}
      />
      <FieldError id="act-body-error" message={e.body} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] text-graphite" role="status">
          {state.ok ? state.message : ''}
        </span>
        <button type="submit" disabled={pending} className="btn btn-secondary btn-sm">
          {pending ? 'Saving…' : 'Log activity'}
        </button>
      </div>
    </form>
  );
}

type ContactIn = { name: string; phone: string; district: string; owner: string; tags: string; emailOptIn: boolean; smsOptIn: boolean };

/** Contact details, tags, owner and marketing consent. */
export function ContactForm({ contactId, contact, staff }: { contactId: string; contact: ContactIn; staff: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveContact.bind(null, contactId), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div>
        <label className="label" htmlFor="ct-name">
          Name
        </label>
        <input id="ct-name" name="name" defaultValue={v.name ?? contact.name} className="field field-sm text-[13px]" />
      </div>
      <div>
        <label className="label" htmlFor="ct-phone">
          Mobile
        </label>
        <input
          id="ct-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          defaultValue={v.phone ?? contact.phone}
          placeholder="01712-345678"
          className="field field-sm text-[13px]"
          aria-invalid={e.phone ? true : undefined}
          aria-describedby={e.phone ? 'ct-phone-error' : undefined}
        />
        <FieldError id="ct-phone-error" message={e.phone} />
      </div>
      <div>
        <label className="label" htmlFor="ct-district">
          District
        </label>
        <select id="ct-district" name="district" defaultValue={v.district ?? contact.district} className="field field-sm text-[13px]" aria-invalid={e.district ? true : undefined}>
          <option value="">Not known</option>
          {DIVISIONS.map((d) => (
            <optgroup key={d.name} label={`${d.name} division`}>
              {d.districts.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <FieldError id="ct-district-error" message={e.district} />
      </div>
      <div>
        <label className="label" htmlFor="ct-tags">
          Tags
        </label>
        <input id="ct-tags" name="tags" defaultValue={v.tags ?? contact.tags.split(',').join(', ')} placeholder="vip, wedding-season, size-m" className="field field-sm text-[13px]" aria-describedby="ct-tags-help" />
        <p id="ct-tags-help" className="help">
          Separate with commas. Use tags to group contacts for campaigns.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="ct-owner">
          Looked after by
        </label>
        <input id="ct-owner" name="owner" list="ct-staff" defaultValue={v.owner ?? contact.owner} placeholder="Unassigned" className="field field-sm text-[13px]" />
        <datalist id="ct-staff">
          {staff.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      <fieldset className="flex flex-col gap-3 border-t border-hairline pt-4">
        <legend className="mb-2 text-[12px] text-graphite">Marketing consent. Change only when the customer asks you to.</legend>
        <label className="flex items-center justify-between gap-4 text-[13px]">
          Email offers and new collections
          <input type="checkbox" role="switch" name="emailOptIn" defaultChecked={contact.emailOptIn} className="switch" />
        </label>
        <label className="flex items-center justify-between gap-4 text-[13px]">
          SMS offers and new collections
          <input type="checkbox" role="switch" name="smsOptIn" defaultChecked={contact.smsOptIn} className="switch" />
        </label>
      </fieldset>
      <button type="submit" disabled={pending} className="btn btn-secondary btn-sm self-end">
        {pending ? 'Saving…' : 'Save contact'}
      </button>
    </form>
  );
}

/** Adds a follow-up task, with or without a contact. */
export function TaskForm({ contactId, defaultDue, staff, me }: { contactId: string | null; defaultDue: string; staff: string[]; me: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createTask.bind(null, contactId), {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  const id = contactId ? `task-${contactId}` : 'task-new';
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3" noValidate>
      <div>
        <label className="label" htmlFor={`${id}-title`}>
          Follow-up
        </label>
        <input
          id={`${id}-title`}
          name="title"
          maxLength={200}
          placeholder="Call about the panjabi alteration"
          className="field field-sm text-[13px]"
          aria-invalid={e.title ? true : undefined}
          aria-describedby={e.title ? `${id}-title-error` : undefined}
        />
        <FieldError id={`${id}-title-error`} message={e.title} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor={`${id}-due`}>
            Due
          </label>
          <input id={`${id}-due`} name="due" type="date" defaultValue={defaultDue} className="field field-sm text-[13px]" aria-invalid={e.due ? true : undefined} />
          <FieldError id={`${id}-due-error`} message={e.due} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-who`}>
            Assign to
          </label>
          <input id={`${id}-who`} name="assignee" list={`${id}-staff`} defaultValue={me} className="field field-sm text-[13px]" />
          <datalist id={`${id}-staff`}>
            {staff.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] text-graphite" role="status">
          {state.ok ? state.message : ''}
        </span>
        <button type="submit" disabled={pending} className="btn btn-secondary btn-sm">
          {pending ? 'Adding…' : 'Add follow-up'}
        </button>
      </div>
    </form>
  );
}

/** A follow-up with a done checkbox (and delete). */
export function TaskItem({ id, title, due, overdue, done, assignee, contact }: { id: string; title: string; due: string; overdue: boolean; done: boolean; assignee: string; contact?: React.ReactNode }) {
  const [pending, start] = useTransition();
  const [checked, setChecked] = useState(done);
  return (
    <li className={cn('flex items-start gap-3 py-3', pending && 'opacity-60')}>
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        onChange={(ev) => {
          const next = ev.target.checked;
          setChecked(next);
          start(() => setTaskDone(id, next));
        }}
        aria-label={`Done: ${title}`}
        className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-ink"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={cn('text-[13px] leading-snug', checked && 'text-graphite line-through')}>{title}</span>
        <span className="flex flex-wrap gap-x-2 text-[12px] text-graphite">
          <span className={cn(overdue && !checked && 'font-medium text-critical')}>{overdue && !checked ? `Overdue · ${due}` : due}</span>
          {assignee ? <span>· {assignee}</span> : null}
          {contact ? <span>· {contact}</span> : null}
        </span>
      </div>
      <button type="button" disabled={pending} onClick={() => start(() => deleteTask(id))} aria-label={`Delete follow-up: ${title}`} className="icon-btn h-8 w-8 text-graphite hover:text-ink">
        <TrashIcon size={14} />
      </button>
    </li>
  );
}
