'use server';

import { revalidateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { CATALOG_TAG, productTag } from '@/lib/catalog';
import { db } from '@/lib/db';
import { CheckoutError, RECENT_ORDERS_COOKIE, createOrderFromBag } from '@/lib/orders';
import { readOwnerKey } from '@/lib/owner';
import { rateLimit, tooManyMessage } from '@/lib/rate-limit';
import { maskMobile, normalizeBdMobile } from '@/lib/bd';
import { getSettingsFresh } from '@/lib/settings';
import { DEVICES, SOURCES } from '@/lib/track';
import { cardBrand, luhnValid } from '@/lib/utils';
import { PAYMENT_LABELS, cardSchema, checkoutSchema, toFieldErrors, type FormState } from '@/lib/validation';

const DECLINE_TEST_CARD = '4000000000000002';

const FIELDS = ['email', 'name', 'line1', 'line2', 'city', 'region', 'postcode', 'phone', 'shippingMethod', 'paymentType', 'wallet', 'giftMessage', 'cardName', 'smsOptIn'];

function renameErrors(raw: Record<string, string>) {
  const errors: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) errors[k.replace(/^address\./, '').replace(/^card\.(\w)/, (_, c: string) => `card${c.toUpperCase()}`)] = v;
  return errors;
}

export async function placeOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const k of FIELDS) values[k] = String(formData.get(k) ?? '');

  const parsed = checkoutSchema.safeParse({
    email: formData.get('email'),
    address: {
      name: formData.get('name'),
      phone: formData.get('phone') ?? '',
      line1: formData.get('line1'),
      line2: formData.get('line2') ?? '',
      city: formData.get('city'),
      region: formData.get('region') ?? '',
      postcode: formData.get('postcode') ?? '',
    },
    shippingMethod: formData.get('shippingMethod'),
    paymentType: formData.get('paymentType'),
    giftMessage: formData.get('giftMessage') ?? '',
    newsletter: formData.get('newsletter') === 'on',
    smsOptIn: formData.get('smsOptIn') === 'on',
  });
  if (!parsed.success) {
    return { errors: renameErrors(toFieldErrors(parsed.error)), values, message: 'Check the highlighted fields.' };
  }
  const data = parsed.data;

  const limit = await rateLimit('checkout', 10, 10 * 60);
  if (!limit.ok) return { message: tooManyMessage(limit.retryAfter), values };

  const settings = await getSettingsFresh();
  const enabled = { cod: settings.codEnabled, bkash: settings.bkashEnabled, nagad: settings.nagadEnabled, card: settings.cardEnabled };
  if (!enabled[data.paymentType]) return { errors: { paymentType: `${PAYMENT_LABELS[data.paymentType]} isn’t available right now. Choose another way to pay.` }, values };

  // ---- Payment (test mode). When live, bKash, Nagad and cards go through the payment gateway's
  // hosted page (SSLCommerz, or bKash/Nagad's own checkout), so wallet PINs and card numbers
  // never touch this server.
  let paymentMethod: string = PAYMENT_LABELS[data.paymentType];
  if (data.paymentType === 'bkash' || data.paymentType === 'nagad') {
    const wallet = normalizeBdMobile(String(formData.get('wallet') ?? ''));
    if (!wallet) return { errors: { wallet: `Enter the 11-digit number of your ${PAYMENT_LABELS[data.paymentType]} account` }, values };
    paymentMethod = `${PAYMENT_LABELS[data.paymentType]} ${maskMobile(wallet)}`;
  }
  if (data.paymentType === 'card') {
    const card = cardSchema.safeParse({
      number: String(formData.get('cardNumber') ?? ''),
      expiry: formData.get('cardExpiry'),
      cvc: formData.get('cardCvc'),
      name: formData.get('cardName'),
    });
    if (!card.success) return { errors: renameErrors(Object.fromEntries(Object.entries(toFieldErrors(card.error)).map(([k, v]) => [`card.${k}`, v]))), values, message: 'Check your card details.' };
    const digits = card.data.number;
    if (!luhnValid(digits)) return { errors: { cardNumber: 'Enter a valid card number' }, values };
    const [, mm, yy] = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.data.expiry)!;
    const expiry = new Date(2000 + Number(yy), Number(mm), 1); // first day of the following month
    if (expiry <= new Date()) return { errors: { cardExpiry: 'This card has expired' }, values };
    if (digits === DECLINE_TEST_CARD) {
      return { message: 'Your card was declined. No payment was taken. Try another card, or pay by bKash, Nagad or cash on delivery.', values };
    }
    paymentMethod = `${cardBrand(digits)} ending ${digits.slice(-4)}`;
  }

  const source = SOURCES.find((x) => x === formData.get('source')) ?? 'direct';
  const device = DEVICES.find((x) => x === formData.get('device')) ?? '';

  const ownerKey = await readOwnerKey();
  if (!ownerKey) return { message: 'Your bag is empty.', values };
  const user = await getCurrentUser();

  let order;
  try {
    order = await createOrderFromBag({
      ownerKey,
      userId: user?.id ?? null,
      email: data.email,
      address: data.address,
      shippingMethod: data.shippingMethod,
      giftMessage: data.giftMessage,
      paymentType: data.paymentType,
      paymentMethod,
      emailOptIn: data.newsletter,
      smsOptIn: data.smsOptIn,
      source,
      device,
    });
  } catch (e) {
    if (e instanceof CheckoutError) return { message: e.message, values };
    console.error('[checkout] failed', e);
    return { message: 'We couldn’t place your order and nothing was charged. Please try again.', values };
  }

  // Post-order bookkeeping: none of it may fail the order.
  try {
    if (data.newsletter) {
      await db.subscriber.upsert({ where: { email: data.email }, create: { email: data.email, source: 'checkout' }, update: {} });
    }
    if (user && formData.get('saveAddress') === 'on') {
      const count = await db.address.count({ where: { userId: user.id } });
      if (count < 10) await db.address.create({ data: { ...data.address, userId: user.id, isDefault: count === 0 } });
    }
    const soldOut = await db.variant.count({ where: { id: { in: order.items.map((i) => i.variantId!).filter(Boolean) }, stock: 0 } });
    if (soldOut > 0) {
      revalidateTag(CATALOG_TAG, 'max');
      for (const slug of new Set(order.items.map((i) => i.productSlug))) revalidateTag(productTag(slug), 'max');
    }
  } catch (e) {
    console.error('[checkout] post-order step failed', e);
  }

  // Lets a guest view their own confirmation page. httpOnly, so scripts can't read it.
  const jar = await cookies();
  const recent = (jar.get(RECENT_ORDERS_COOKIE)?.value ?? '').split('.').filter((s) => /^[a-z0-9]{20,40}$/.test(s));
  jar.set(RECENT_ORDERS_COOKIE, [order.id, ...recent].slice(0, 5).join('.'), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(`/order/${order.number}`);
}
