'use client';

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
  lookbookImage: string;
  womenImage: string;
  menImage: string;
};

export function SettingsForm({ settings }: { settings: SettingsValues }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveSettings, {});
  const [, start] = useTransition();
  const [announcement, setAnnouncement] = useState(settings.announcement);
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
      <FormMessage state={state} />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <section className="card card-pad flex flex-col gap-5" aria-labelledby="st-home">
            <div className="flex flex-col gap-1">
              <h2 id="st-home" className="card-title">
                Homepage
              </h2>
              <span className="text-[12px] text-graphite">
                The announcement bar and the home page images. Changes go live as soon as you save. The hero slideshow is in{' '}
                <a href="#hero-slides" className="link">
                  Hero slides
                </a>
                , below.
              </span>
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
            <div className="grid grid-cols-1 gap-6 border-t border-hairline pt-5 sm:grid-cols-2">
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
          <section id="store-details" className="card card-pad flex scroll-mt-6 flex-col gap-5" aria-labelledby="st-store">
            <h2 id="st-store" className="card-title">
              Store details
            </h2>
            {text('storeName', 'Store name', { maxLength: 60 })}
            {text('careEmail', 'Client care email', { type: 'email', maxLength: 120 }, 'Shown in the footer, on the help page and in emails.')}
            {text('carePhone', 'Client care phone', { type: 'tel', maxLength: 30, placeholder: '01XXX-XXXXXX' }, 'A Bangladeshi mobile adds WhatsApp and call buttons to the footer and help page.')}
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

      {/* The page is long, so Save stays in reach at the bottom of the screen wherever you are. */}
      <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-paper shadow-[0_8px_30px_rgba(0,0,0,0.18)] md:bottom-5 md:ml-auto md:w-[min(100%,460px)]">
        <span className="min-w-0 truncate text-[12px] text-ash" aria-hidden="true">
          {pending ? 'Saving your changes…' : state.ok ? 'All changes saved' : state.message ? 'Check the fields marked above' : 'Changes go live when you save'}
        </span>
        <button type="submit" disabled={pending} className="btn btn-inverse h-10 shrink-0 text-[12px]">
          {pending ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  );
}
