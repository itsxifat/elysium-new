import { z } from 'zod';
import { COUNTRY, isDistrict, normalizeBdMobile } from './bd';

export type FieldErrors = Record<string, string>;

/** Turns zod issues into { field: firstMessage }. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.') || '_form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  values?: Record<string, string>;
};

export function formValues(fd: FormData, keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = fd.get(k);
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

const text = (max: number) => z.string().trim().max(max, { error: `Keep this under ${max} characters` });
const required = (label: string, max = 120) =>
  z.string().trim().min(1, { error: `Enter your ${label}` }).max(max, { error: `Keep this under ${max} characters` });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, { error: 'That email address is too long' })
  .pipe(z.email({ error: 'Enter a valid email address, like name@example.com' }));

export const passwordSchema = z
  .string()
  .min(10, { error: 'Use at least 10 characters' })
  .max(200, { error: 'Use at most 200 characters' });

export const registerSchema = z.object({
  name: required('name', 80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Enter your password' }).max(200),
});

export const bdMobileSchema = z
  .string()
  .trim()
  .min(1, { error: 'Enter a mobile number' })
  .transform((v, ctx) => {
    const n = normalizeBdMobile(v);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'Enter an 11-digit mobile number, like 01712-345678' });
      return z.NEVER;
    }
    return n;
  });

export const addressSchema = z.object({
  name: required('full name', 80),
  phone: bdMobileSchema,
  line1: required('house, road and area', 160),
  line2: text(120).default(''),
  city: required('area or thana', 80),
  region: z
    .string()
    .trim()
    .refine((v) => isDistrict(v), { error: 'Choose your district' }),
  postcode: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, { error: 'Postcodes in Bangladesh have 4 digits' })
    .default(''),
  country: z.literal(COUNTRY).default(COUNTRY),
});

export const PAYMENT_TYPES = ['cod', 'bkash', 'nagad', 'card'] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_LABELS: Record<PaymentType, string> = {
  cod: 'Cash on delivery',
  bkash: 'bKash',
  nagad: 'Nagad',
  card: 'Card',
};

/** An uploaded image (/media/…) or one of the store's own static images (/images/…). */
export const IMAGE_PATH = /^(\/media\/[a-f0-9]{32}\.(jpg|png|webp)|\/images\/[a-z0-9][a-z0-9\-/]*\.(jpg|png|webp))$/;
export const imagePathSchema = z.union([z.literal(''), z.string().regex(IMAGE_PATH, { error: 'Upload an image or use a path under /images/' })]);

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, { error: 'Choose a rating' }).max(5, { error: 'Choose a rating' }),
  fit: z.coerce.number().int().min(1).max(5).default(3),
  sizeBought: text(20).default(''),
  usualSize: text(20).default(''),
  title: z.string().trim().min(3, { error: 'Add a short headline' }).max(80, { error: 'Keep the headline under 80 characters' }),
  body: z
    .string()
    .trim()
    .min(30, { error: 'Tell us a little more: at least 30 characters' })
    .max(2000, { error: 'Keep your review under 2,000 characters' }),
  name: required('display name', 40),
  email: emailSchema,
  photos: z.array(z.string().regex(/^\/media\/[a-f0-9]{32}\.(jpg|png|webp)$/)).max(3).default([]),
});

export const cardSchema = z.object({
  number: z.string().transform((s) => s.replace(/\D/g, '')),
  expiry: z.string().trim().regex(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/, { error: 'Use MM / YY' }),
  cvc: z.string().trim().regex(/^\d{3,4}$/, { error: 'Enter the 3 or 4 digit security code' }),
  name: required('name on the card', 80),
});

export const checkoutSchema = z.object({
  email: emailSchema,
  address: addressSchema,
  shippingMethod: z.enum(['standard', 'express']),
  paymentType: z.enum(PAYMENT_TYPES, { error: 'Choose how you would like to pay' }),
  giftMessage: text(240).default(''),
  newsletter: z.boolean().default(false),
  smsOptIn: z.boolean().default(false),
});
