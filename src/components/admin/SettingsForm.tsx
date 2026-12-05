'use client';

import Image from 'next/image';
import { useActionState, useState, useTransition } from 'react';
import { saveSettings } from '@/actions/admin-catalog';
import { ImageField } from '@/components/admin/ImageField';
import { FieldError, FormMessage } from '@/components/ui';
import { CURRENCY_SYMBOL, centsToInput } from '@/lib/money';
import type { FormState } from '@/lib/validation';

export type SettingsValues = {
  storeName: string;
  careEmail: string;
  carePhone: string;
  careHours: string;
  freeShippingThreshold: number;
  dhakaRate: number;
  outsideDhakaRate: number;
  expressRate: number;
  vatRateBps: number;
  vatNumber: string;
  codEnabled: boolean;
  codMaxTotal: number;
  bkashEnabled: boolean;
  nagadEnabled: boolean;
  cardEnabled: boolean;
  returnWindowDays: number;
  announcement: string;
  heroEyebrow: string;
  heroTitle: string;
  heroCtaLabel: string;
  heroCtaHref: string;
  heroImage: string;
  lookbookImage: string;
  womenImage: string;
  menImage: string;
};

export function SettingsForm({ settings }: { settings: SettingsValues }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveSettings, {});
  const [, start] = useTransition();
  const [announcement, setAnnouncement] = useState(settings.announcement);
  const [eyebrow, setEyebrow] = useState(settings.heroEyebrow);
  const [title, setTitle] = useState(settings.heroTitle);
  const [cta, setCta] = useState(settings.heroCtaLabel);
  const [hero, setHero] = useState(settings.heroImage);
  const e = state.errors ?? {};

  const describedBy = (k: string, help?: string) => [help ? `st-${k}-help` : '', e[k] ? `st-${k}-error` : ''].filter(Boolean).join(' ') || undefined;

  const text = (k: keyof SettingsValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, help?: string) => (
    <div>
      <label className="label" htmlFor={`st-${k}`}>
        {label}
      </label>
      <input id={`st-${k}`} name={k} defaultValue={String(settings[k])} className="field" aria-invalid={e[k] ? true : undefined} aria-describedby={describedBy(k, help)} {...props} />
      {help ? (
        <p id={`st-${k}-help`} className="help">
          {help}
        </p>
      ) : null}
      <FieldError id={`st-${k}-error`} message={e[k]} />
    </div>
  );
  const money = (k: keyof SettingsValues, label: string, help?: string) => (
    <div>
      <label className="label" htmlFor={`st-${k}`}>
        {label}
      </label>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-graphite">
          {CURRENCY_SYMBOL}
        </span>
        <input
          id={`st-${k}`}
          name={k}
          inputMode="decimal"
          defaultValue={centsToInput(settings[k] as number)}
          className="field tabular pl-7"
          aria-invalid={e[k] ? true : undefined}
          aria-describedby={describedBy(k, help)}
        />
      </div>
      {help ? (
        <p id={`st-${k}-help`} className="help">
          {help}
        </p>
      ) : null}
      <FieldError id={`st-${k}-error`} message={e[k]} />
    </div>
  );
  const toggle = (k: keyof SettingsValues, label: string, note: string) => (
    <label className="flex items-center justify-between gap-4 border-b border-hairline py-3 last:border-b-0">
      <span className="flex flex-col gap-0.5">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="text-[12px] text-graphite">{note}</span>
      </span>
      <input type="checkbox" role="switch" name={k} defaultChecked={settings[k] as boolean} className="switch" />
    </label>
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        start(() => formAction(fd));
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <FormMessage state={state} />
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary h-10 text-[12px]">
          {pending ? 'Saving…' : 'Save settings'}
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-home">
            <div className="flex flex-col gap-1">
              <h2 id="st-home" className="card-title">
                Homepage
              </h2>
              <span className="text-[12px] text-graphite">The announcement bar, the hero and the department images. Changes go live as soon as you save.</span>
            </div>
            <div aria-label="Preview" className="flex flex-col overflow-hidden border border-panel">
              {announcement ? <div className="bg-ink px-4 py-2 text-center text-[11px] text-paper">{announcement}</div> : null}
              <div className="relative flex min-h-[200px] flex-col justify-end bg-[radial-gradient(110%_80%_at_50%_30%,#3B3937_0%,#1C1B1A_100%)]">
                {hero ? <Image src={hero} alt="" fill sizes="600px" className="object-cover" /> : null}
                <div className="relative m-4 flex max-w-[260px] flex-col gap-2 rounded-card bg-ink p-5 text-paper">
                  <span className="text-[11px] text-ash">{eyebrow || 'Eyebrow'}</span>
                  <span className="text-[26px] leading-none tracking-[-0.03em]">{title || 'Title'}</span>
                  <span className="mt-2 inline-flex h-8 items-center self-start bg-paper px-3 text-[11px] font-medium text-ink">{cta || 'Button'}</span>
                </div>
              </div>
            </div>
            <div>
              <div className="flex justify-between">
                <label className="label" htmlFor="st-announcement">
                  Announcement bar
                </label>
                <span className="tabular text-[12px] text-graphite">{announcement.length} / 140</span>
              </div>
              <input
                id="st-announcement"
                name="announcement"
                value={announcement}
                onChange={(ev) => setAnnouncement(ev.target.value)}
                maxLength={140}
                placeholder="Leave empty to hide the bar"
                className="field"
                aria-invalid={e.announcement ? true : undefined}
              />
              <FieldError id="st-announcement-error" message={e.announcement} />
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="st-heroEyebrow">
                  Hero eyebrow
                </label>
                <input id="st-heroEyebrow" name="heroEyebrow" value={eyebrow} onChange={(ev) => setEyebrow(ev.target.value)} maxLength={60} className="field" aria-invalid={e.heroEyebrow ? true : undefined} />
                <FieldError id="st-heroEyebrow-error" message={e.heroEyebrow} />
              </div>
              <div>
                <label className="label" htmlFor="st-heroTitle">
                  Hero title
                </label>
                <input id="st-heroTitle" name="heroTitle" value={title} onChange={(ev) => setTitle(ev.target.value)} maxLength={60} className="field" aria-invalid={e.heroTitle ? true : undefined} />
                <FieldError id="st-heroTitle-error" message={e.heroTitle} />
              </div>
              <div>
                <label className="label" htmlFor="st-heroCtaLabel">
                  Button label
                </label>
                <input id="st-heroCtaLabel" name="heroCtaLabel" value={cta} onChange={(ev) => setCta(ev.target.value)} maxLength={40} className="field" aria-invalid={e.heroCtaLabel ? true : undefined} />
                <FieldError id="st-heroCtaLabel-error" message={e.heroCtaLabel} />
              </div>
              {text('heroCtaHref', 'Button link', { maxLength: 120 }, 'A store path, like /collections/collection-01')}
            </div>
            <div className="grid grid-cols-1 gap-6 border-t border-hairline pt-5 sm:grid-cols-2">
              <ImageField name="heroImage" label="Hero image" value={settings.heroImage} ratio="16/9" help="Wide, at least 1600 px. Keep the subject to the right." error={e.heroImage} onChange={setHero} />
              <ImageField name="lookbookImage" label="Lookbook band" value={settings.lookbookImage} ratio="16/9" help="Wide, shown above the footer story." error={e.lookbookImage} />
              <ImageField name="womenImage" label="Women department" value={settings.womenImage} help="Portrait, 4:5." error={e.womenImage} />
              <ImageField name="menImage" label="Men department" value={settings.menImage} help="Portrait, 4:5." error={e.menImage} />
            </div>
          </section>

          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-ship">
            <div className="flex flex-col gap-1">
              <h2 id="st-ship" className="card-title">
                Delivery
              </h2>
              <span className="text-[12px] text-graphite">Charged per order at checkout. Existing orders keep the amounts they were charged.</span>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {money('dhakaRate', 'Inside Dhaka · 1–2 working days')}
              {money('outsideDhakaRate', 'Outside Dhaka · 3–5 working days')}
              {money('expressRate', 'Express in Dhaka · next working day')}
              {money('freeShippingThreshold', 'Free standard delivery over', 'Set to 0 to always charge for delivery.')}
            </div>
          </section>

          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-pay">
            <div className="flex flex-col gap-1">
              <h2 id="st-pay" className="card-title">
                Payments
              </h2>
              <span className="text-[12px] text-graphite">Which payment methods customers can choose at checkout.</span>
            </div>
            <div className="flex flex-col">
              {toggle('codEnabled', 'Cash on delivery', 'The courier collects cash; the order is marked paid when delivered.')}
              {toggle('bkashEnabled', 'bKash', 'Customers approve the payment in their bKash app.')}
              {toggle('nagadEnabled', 'Nagad', 'Customers approve the payment in their Nagad app.')}
              {toggle('cardEnabled', 'Cards', 'Visa, Mastercard and Amex, through the payment gateway.')}
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {money('codMaxTotal', 'Cash on delivery up to', 'Larger orders must be paid in advance.')}
            </div>
          </section>

          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-vat">
            <div className="flex flex-col gap-1">
              <h2 id="st-vat" className="card-title">
                VAT
              </h2>
              <span className="text-[12px] text-graphite">Prices include VAT. Receipts show how much of each order is VAT; nothing is added at checkout.</span>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="st-vatRate">
                  VAT rate
                </label>
                <div className="relative">
                  <input
                    id="st-vatRate"
                    name="vatRate"
                    inputMode="decimal"
                    defaultValue={(settings.vatRateBps / 100).toString()}
                    className="field tabular pr-8"
                    aria-invalid={e.vatRate ? true : undefined}
                    aria-describedby={['st-vatRate-help', e.vatRate ? 'st-vatRate-error' : ''].filter(Boolean).join(' ')}
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[14px] text-graphite">
                    %
                  </span>
                </div>
                <p id="st-vatRate-help" className="help">
                  10% for readymade garments at branded outlets. Confirm with your accountant.
                </p>
                <FieldError id="st-vatRate-error" message={e.vatRate} />
              </div>
              {text('vatNumber', 'BIN (VAT registration number)', { maxLength: 20, inputMode: 'numeric' }, 'Printed on receipts once set.')}
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-store">
            <h2 id="st-store" className="card-title">
              Store details
            </h2>
            {text('storeName', 'Store name', { maxLength: 60 })}
            {text('careEmail', 'Client care email', { type: 'email', maxLength: 120 }, 'Shown on the help page and in emails.')}
            {text('carePhone', 'Client care phone', { type: 'tel', maxLength: 30, placeholder: '+880 1XXX-XXXXXX' })}
            {text('careHours', 'Client care hours', { maxLength: 80 })}
          </section>
          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-returns">
            <h2 id="st-returns" className="card-title">
              Exchanges and returns
            </h2>
            {text('returnWindowDays', 'Return window in days', { type: 'number', min: 0, max: 365, inputMode: 'numeric' }, 'Customers can start a return from their account within this many days of delivery.')}
          </section>
        </div>
      </div>
    </form>
  );
}
