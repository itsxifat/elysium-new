'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { placeOrder } from '@/actions/checkout';
import { ChevronDown, GiftIcon, LockIcon } from '@/components/icons';
import { FieldError, ProductImage } from '@/components/ui';
import { DIVISIONS, ZONE_LABELS, formatBdMobile, zoneFor } from '@/lib/bd';
import { formatMoney } from '@/lib/money';
import { SHIPPING_METHODS, computeTotals, deliveryNote, methodAvailable, shippingRate, type DiscountRule, type PricingSettings, type ShippingMethod } from '@/lib/pricing';
import { session } from '@/lib/track';
import { cardBrand, cn } from '@/lib/utils';
import { PAYMENT_LABELS, type FormState, type PaymentType } from '@/lib/validation';

type Line = { id: string; name: string; colour: string; colourHex: string; size: string; price: number; quantity: number; image: string | null };
type Address = { id: string; name: string; line1: string; line2: string; city: string; region: string; postcode: string; country: string; phone: string };
export type PaymentOptions = { cod: boolean; bkash: boolean; nagad: boolean; card: boolean; codMaxTotal: number };

const PAYMENT_NOTES: Record<PaymentType, string> = {
  cod: 'Pay the courier in cash when your order arrives',
  bkash: 'Approve the payment in your bKash app',
  nagad: 'Approve the payment in your Nagad app',
  card: 'Visa, Mastercard or Amex',
};

export function CheckoutForm({
  lines,
  pricing,
  discount,
  user,
  addresses,
  payments,
}: {
  lines: Line[];
  pricing: PricingSettings;
  discount: DiscountRule | null;
  user: { email: string; name: string; newsletter: boolean } | null;
  addresses: Address[];
  payments: PaymentOptions;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(placeOrder, {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const [addressId, setAddressId] = useState<string>(addresses[0]?.id ?? 'new');
  const preset = addresses.find((a) => a.id === addressId);
  const [district, setDistrict] = useState<string>(v.region ?? preset?.region ?? '');
  const zone = zoneFor(district || 'Dhaka');
  const [chosenMethod, setMethod] = useState<ShippingMethod>((v.shippingMethod as ShippingMethod) || 'standard');
  const method: ShippingMethod = methodAvailable(zone, chosenMethod) ? chosenMethod : 'standard';
  const [card, setCard] = useState('');
  const [expiry, setExpiry] = useState('');
  const [gift, setGift] = useState(!!v.giftMessage);
  const [visit, setVisit] = useState({ source: '', device: '' });
  useEffect(() => {
    const s = session();
    setVisit({ source: s.source, device: s.device });
  }, []);

  const totals = computeTotals(lines, pricing, method, discount, zone);
  const merchandise = totals.subtotal - totals.discount;
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const addr = (k: keyof Address) => v[k] ?? preset?.[k] ?? '';
  const formKey = `${addressId}`; // re-mount address inputs when a saved address is picked

  const options = (['cod', 'bkash', 'nagad', 'card'] as const).filter((p) => payments[p]);
  const codTooHigh = totals.total > payments.codMaxTotal;
  const firstAllowed = options.find((p) => p !== 'cod' || !codTooHigh) ?? 'cod';
  const [chosenPay, setPay] = useState<PaymentType>((v.paymentType as PaymentType) || firstAllowed);
  const pay: PaymentType = chosenPay === 'cod' && codTooHigh ? firstAllowed : chosenPay;

  function pickAddress(id: string) {
    setAddressId(id);
    const a = addresses.find((x) => x.id === id);
    setDistrict(a?.region ?? '');
  }

  const err = (k: string) => (e[k] ? { 'aria-invalid': true as const, 'aria-describedby': `co-${k}-error` } : {});

  // The order summary: a panel beside the form on wide screens, a fold-out under the title on phones.
  const summary = (
    <>
      <ul className="flex flex-col gap-4">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center gap-3.5">
            <ProductImage src={l.image} alt="" tone={l.colourHex} sizes="56px" className="aspect-[3/4] w-14 shrink-0 rounded-[10px]" />
            <div className="flex flex-1 flex-col gap-1 text-[13px]">
              <span className="font-medium">{l.name}</span>
              <span className="text-graphite">
                {l.colour} · {l.size} · Qty {l.quantity}
              </span>
            </div>
            <span className="tabular text-[13px]">{formatMoney(l.price * l.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-3 border-t border-line pt-5 text-[13px]">
        <Row label="Subtotal" value={formatMoney(totals.subtotal)} />
        {totals.discount > 0 ? <Row label={`Promo ${discount?.code}`} value={`−${formatMoney(totals.discount)}`} /> : null}
        <Row label={`Delivery · ${zone === 'dhaka' ? 'Dhaka' : 'outside Dhaka'}`} value={totals.shipping === 0 ? 'Free' : formatMoney(totals.shipping)} />
      </dl>
      <div className="flex flex-col gap-1.5 border-t border-line pt-[18px]">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-medium">Total</span>
          <span className="tabular text-[22px] font-medium tracking-[-0.02em]">{formatMoney(totals.total)}</span>
        </div>
        <span className="self-end text-[12px] text-graphite">Includes {formatMoney(totals.vat)} VAT</span>
      </div>
      {totals.freeShippingRemaining > 0 ? (
        <p className="text-[12px] leading-relaxed text-body">Add {formatMoney(totals.freeShippingRemaining)} more for free delivery anywhere in Bangladesh.</p>
      ) : null}
      <Link href="/bag" className="link self-start">
        Edit bag
      </Link>
    </>
  );

  return (
    <div className="mx-auto flex max-w-[1280px] flex-wrap items-start gap-x-24 gap-y-12 px-[clamp(20px,2.8vw,40px)] pt-6 pb-16 md:pt-12 md:pb-24">
      <form action={action} className="flex max-w-[680px] min-w-0 flex-[1.4_1_520px] flex-col gap-10 md:gap-12" noValidate>
        <div className="flex flex-col gap-4">
          <h1 className="text-[clamp(28px,2.8vw,40px)] leading-none tracking-[-0.03em]">Checkout</h1>
          {/* Phones: what you're buying and the total, folded into one bar you can open. */}
          <details className="group rounded-card bg-bone md:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 text-[13px] [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-medium">
                <span className="group-open:hidden">Show order summary</span>
                <span className="hidden group-open:inline">Hide order summary</span>
                <span className="text-graphite">({count})</span>
                <ChevronDown className="transition-transform group-open:rotate-180" />
              </span>
              <span className="tabular text-[16px] font-medium tracking-[-0.01em]">{formatMoney(totals.total)}</span>
            </summary>
            <div className="flex flex-col gap-5 px-5 pt-1 pb-5">{summary}</div>
          </details>
        </div>

        {state.message ? (
          <p role="alert" className="notice notice-error">
            {state.message}
          </p>
        ) : null}

        {/* 1 Contact */}
        <section aria-labelledby="co-contact" className="flex flex-col gap-[18px]">
          <div className="flex items-baseline justify-between gap-4">
            <Step n={1} id="co-contact">
              Contact
            </Step>
            {!user ? (
              <Link href="/account/login?next=/checkout" className="text-[12px] underline underline-offset-4">
                Sign in
              </Link>
            ) : (
              <span className="text-[12px] text-graphite">Signed in as {user.name}</span>
            )}
          </div>
          <div>
            <label className="label" htmlFor="co-email">
              Email
            </label>
            <input id="co-email" name="email" type="email" autoComplete="email" defaultValue={v.email ?? user?.email} placeholder="you@example.com" className="field" {...err('email')} />
            <FieldError id="co-email-error" message={e.email} />
          </div>
          <div>
            <label className="label" htmlFor="co-phone">
              Mobile number
            </label>
            <input
              id="co-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              defaultValue={v.phone ?? (preset?.phone ? formatBdMobile(preset.phone) : '')}
              placeholder="01712-345678"
              aria-describedby={e.phone ? 'co-phone-error' : 'co-phone-help'}
              className="field"
              {...err('phone')}
            />
            {e.phone ? <FieldError id="co-phone-error" message={e.phone} /> : <p id="co-phone-help" className="help">The courier calls this number before delivering. We text your order updates to it.</p>}
          </div>
          <fieldset className="flex flex-col">
            <legend className="sr-only">Marketing preferences</legend>
            <label className="check pt-0 text-[13px] text-body">
              <input type="checkbox" name="newsletter" defaultChecked={user?.newsletter} />
              <span>Email me about new collections and offers</span>
            </label>
            <label className="check pt-0 text-[13px] text-body">
              <input type="checkbox" name="smsOptIn" defaultChecked={v.smsOptIn === 'on'} />
              <span>Text me about new collections and offers</span>
            </label>
          </fieldset>
        </section>

        {/* 2 Delivery */}
        <section aria-labelledby="co-delivery" className="flex flex-col gap-[18px]">
          <Step n={2} id="co-delivery">
            Delivery
          </Step>
          {addresses.length ? (
            <div role="radiogroup" aria-label="Saved addresses" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {addresses.map((a) => (
                <label key={a.id} className={cn('flex cursor-pointer items-start gap-3 border p-4 text-[13px]', addressId === a.id ? 'border-ink' : 'border-line hover:border-field')}>
                  <input type="radio" name="savedAddress" checked={addressId === a.id} onChange={() => pickAddress(a.id)} className="mt-[3px] shrink-0 accent-ink" />
                  <span className="leading-relaxed">
                    <span className="font-medium">{a.name}</span>
                    <br />
                    <span className="text-graphite">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.region} {a.postcode}
                    </span>
                  </span>
                </label>
              ))}
              <label className={cn('flex cursor-pointer items-center gap-3 border p-4 text-[13px]', addressId === 'new' ? 'border-ink' : 'border-line hover:border-field')}>
                <input type="radio" name="savedAddress" checked={addressId === 'new'} onChange={() => pickAddress('new')} className="accent-ink" />
                <span className="font-medium">Use a new address</span>
              </label>
            </div>
          ) : null}

          <div key={formKey} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-name">
                Full name
              </label>
              <input id="co-name" name="name" type="text" autoComplete="name" defaultValue={v.name ?? preset?.name ?? user?.name} className="field" {...err('name')} />
              <FieldError id="co-name-error" message={e.name} />
            </div>
            <div>
              <label className="label" htmlFor="co-region">
                District
              </label>
              <select
                id="co-region"
                name="region"
                autoComplete="address-level1"
                value={district}
                onChange={(ev) => setDistrict(ev.target.value)}
                className="field"
                {...err('region')}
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
              <FieldError id="co-region-error" message={e.region} />
            </div>
            <div>
              <label className="label" htmlFor="co-city">
                Area or thana
              </label>
              <input id="co-city" name="city" type="text" autoComplete="address-level2" defaultValue={addr('city')} placeholder="Gulshan, Dhanmondi, Agrabad…" className="field" {...err('city')} />
              <FieldError id="co-city-error" message={e.city} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-line1">
                Address
              </label>
              <input
                id="co-line1"
                name="line1"
                type="text"
                autoComplete="address-line1"
                defaultValue={addr('line1')}
                placeholder="House, road, block or sector"
                className="field"
                {...err('line1')}
              />
              <FieldError id="co-line1-error" message={e.line1} />
            </div>
            <div>
              <label className="label" htmlFor="co-line2">
                Landmark <span className="font-normal text-graphite">(optional)</span>
              </label>
              <input id="co-line2" name="line2" type="text" autoComplete="address-line2" defaultValue={addr('line2')} placeholder="Near…" className="field" />
            </div>
            <div>
              <label className="label" htmlFor="co-postcode">
                Postcode <span className="font-normal text-graphite">(optional)</span>
              </label>
              <input id="co-postcode" name="postcode" type="text" inputMode="numeric" maxLength={4} autoComplete="postal-code" defaultValue={addr('postcode')} className="field" {...err('postcode')} />
              <FieldError id="co-postcode-error" message={e.postcode} />
            </div>
            <input type="hidden" name="country" value="Bangladesh" />
          </div>
          {district ? (
            <p className="text-[12px] text-graphite" aria-live="polite">
              {ZONE_LABELS[zone]} · we deliver across all 64 districts.
            </p>
          ) : null}
          {user && addressId === 'new' ? (
            <label className="check pt-0 text-[13px] text-body">
              <input type="checkbox" name="saveAddress" defaultChecked />
              <span>Save this address to my account</span>
            </label>
          ) : null}
        </section>

        {/* 3 Delivery method */}
        <section aria-labelledby="co-method" className="flex flex-col gap-[18px]">
          <Step n={3} id="co-method">
            Delivery method
          </Step>
          <div role="radiogroup" aria-labelledby="co-method" className="flex flex-col gap-1.5">
            {SHIPPING_METHODS.map((m) => {
              const available = methodAvailable(zone, m.id);
              const rate = shippingRate(m.id, zone, pricing, merchandise);
              const free = (m.id === 'standard' && discount?.type === 'shipping' && totals.discountApplied) || rate === 0;
              return (
                <label
                  key={m.id}
                  className={cn(
                    'flex min-h-[68px] items-center gap-4 border px-[18px]',
                    !available ? 'cursor-not-allowed border-line text-graphite' : method === m.id ? 'cursor-pointer border-ink' : 'cursor-pointer border-line hover:border-field',
                  )}
                >
                  <input
                    type="radio"
                    name="shippingMethod"
                    value={m.id}
                    checked={method === m.id}
                    disabled={!available}
                    onChange={() => setMethod(m.id)}
                    className="h-[18px] w-[18px] accent-ink"
                  />
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-[14px] font-medium">{m.id === 'express' ? 'Express delivery · Dhaka' : m.label}</span>
                    <span className="text-[12px] text-graphite">{available ? deliveryNote(zone, m.id) : 'Inside Dhaka only'}</span>
                  </span>
                  {available ? <span className="tabular text-[14px]">{free ? 'Free' : formatMoney(rate)}</span> : null}
                </label>
              );
            })}
          </div>
          <label className="check pt-0 text-[13px] text-body">
            <input type="checkbox" checked={gift} onChange={(ev) => setGift(ev.target.checked)} />
            <span className="inline-flex items-center gap-2">
              <GiftIcon /> This is a gift — add a note and leave prices off the packing slip
            </span>
          </label>
          {gift ? (
            <div>
              <label className="label" htmlFor="co-gift">
                Gift note
              </label>
              <textarea id="co-gift" name="giftMessage" rows={3} maxLength={240} defaultValue={v.giftMessage} className="field min-h-[96px]" placeholder="Handwritten on an Elysium card" />
            </div>
          ) : null}
        </section>

        {/* 4 Payment */}
        <section aria-labelledby="co-pay" className="flex flex-col gap-[18px]">
          <Step n={4} id="co-pay">
            Payment
          </Step>
          <div role="radiogroup" aria-labelledby="co-pay" className="flex flex-col gap-1.5">
            {options.map((p) => {
              const blocked = p === 'cod' && codTooHigh;
              return (
                <label
                  key={p}
                  className={cn(
                    'flex min-h-[64px] items-center gap-4 border px-[18px]',
                    blocked ? 'cursor-not-allowed border-line text-graphite' : pay === p ? 'cursor-pointer border-ink' : 'cursor-pointer border-line hover:border-field',
                  )}
                >
                  <input type="radio" name="paymentType" value={p} checked={pay === p} disabled={blocked} onChange={() => setPay(p)} className="h-[18px] w-[18px] accent-ink" />
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-[14px] font-medium">{PAYMENT_LABELS[p]}</span>
                    <span className="text-[12px] text-graphite">{blocked ? `For orders up to ${formatMoney(payments.codMaxTotal)}` : PAYMENT_NOTES[p]}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <FieldError id="co-paymentType-error" message={e.paymentType} />

          {pay === 'bkash' || pay === 'nagad' ? (
            <div className="flex flex-col gap-4 rounded-card bg-bone p-5 md:p-6">
              <div>
                <label className="label" htmlFor="co-wallet">
                  {PAYMENT_LABELS[pay]} account number
                </label>
                <input
                  id="co-wallet"
                  name="wallet"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  defaultValue={v.wallet}
                  placeholder="01712-345678"
                  className="field"
                  {...err('wallet')}
                />
                <FieldError id="co-wallet-error" message={e.wallet} />
              </div>
              <p className="text-[12px] leading-relaxed text-graphite">
                Test mode: the payment is approved straight away and no money moves. When live, you are sent to {PAYMENT_LABELS[pay]} to confirm with your PIN. We never see or store
                your PIN.
              </p>
            </div>
          ) : null}

          {pay === 'card' ? (
          <div className="grid grid-cols-1 gap-4 rounded-card bg-bone p-5 sm:grid-cols-2 md:p-6">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-card">
                Card number
              </label>
              <div className="relative">
                <input
                  id="co-card"
                  name="cardNumber"
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="1234 1234 1234 1234"
                  value={card}
                  onChange={(ev) =>
                    setCard(
                      ev.target.value
                        .replace(/\D/g, '')
                        .slice(0, 19)
                        .replace(/(\d{4})(?=\d)/g, '$1 '),
                    )
                  }
                  className="field pr-24"
                  {...err('cardNumber')}
                />
                {card.replace(/\D/g, '').length >= 2 ? (
                  <span className="absolute top-1/2 right-4 -translate-y-1/2 text-[12px] text-graphite">{cardBrand(card.replace(/\D/g, ''))}</span>
                ) : null}
              </div>
              <FieldError id="co-cardNumber-error" message={e.cardNumber} />
            </div>
            <div>
              <label className="label" htmlFor="co-exp">
                Expiry date
              </label>
              <input
                id="co-exp"
                name="cardExpiry"
                type="text"
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="MM / YY"
                value={expiry}
                onChange={(ev) => {
                  const d = ev.target.value.replace(/\D/g, '').slice(0, 4);
                  setExpiry(d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d);
                }}
                className="field"
                {...err('cardExpiry')}
              />
              <FieldError id="co-cardExpiry-error" message={e.cardExpiry} />
            </div>
            <div>
              <label className="label" htmlFor="co-cvc">
                Security code
              </label>
              <input id="co-cvc" name="cardCvc" type="text" inputMode="numeric" autoComplete="cc-csc" maxLength={4} placeholder="3 or 4 digits" className="field" {...err('cardCvc')} />
              <FieldError id="co-cardCvc-error" message={e.cardCvc} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-cname">
                Name on card
              </label>
              <input id="co-cname" name="cardName" type="text" autoComplete="cc-name" defaultValue={v.cardName} className="field" {...err('cardName')} />
              <FieldError id="co-cardName-error" message={e.cardName} />
            </div>
            <p className="text-[12px] leading-relaxed text-graphite sm:col-span-2">
              Test mode: use 4242 4242 4242 4242 with any future date and CVC. 4000 0000 0000 0002 simulates a decline. Card details are checked and discarded —
              only the brand and last four digits are kept.
            </p>
          </div>
          ) : null}

          {pay === 'cod' ? (
            <p className="rounded-card bg-bone p-5 text-[13px] leading-relaxed text-body md:p-6">
              Please have {formatMoney(totals.total)} ready. You can check the parcel with the courier before you pay.
            </p>
          ) : null}
          <input type="hidden" name="source" value={visit.source} />
          <input type="hidden" name="device" value={visit.device} />
        </section>


        <div className="flex flex-col gap-3.5 border-t border-hairline pt-6 md:pt-8">
          <button type="submit" disabled={pending} className="btn btn-primary h-14 text-[14px] tracking-[0.01em]">
            <LockIcon size={16} />
            {pending ? 'Placing your order…' : pay === 'cod' ? `Confirm order · ${formatMoney(totals.total)}` : `Pay ${formatMoney(totals.total)}`}
          </button>
          <p className="text-[12px] leading-relaxed text-graphite">
            By placing your order you agree to our{' '}
            <Link href="/help#terms" className="text-ink underline underline-offset-2">
              Terms of sale
            </Link>{' '}
            and{' '}
            <Link href="/help#privacy" className="text-ink underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </form>

      <aside aria-labelledby="co-summary" className="flex max-w-[460px] flex-[1_1_340px] flex-col gap-[22px] rounded-card bg-bone p-8 max-md:hidden md:sticky md:top-6">
        <h2 id="co-summary" className="text-[15px] tracking-normal">
          In your bag <span className="font-normal text-graphite">({count})</span>
        </h2>
        {summary}
      </aside>
    </div>
  );
}

function Step({ n, id, children }: { n: number; id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-[17px] tracking-[-0.01em]">
      <span aria-hidden="true" className="grid h-[22px] w-[22px] place-items-center rounded-full bg-ink text-[11px] text-paper">
        {n}
      </span>
      {children}
    </h2>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-body">{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}
