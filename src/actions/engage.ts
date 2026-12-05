'use server';

import { createHash } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { CATALOG_TAG } from '@/lib/catalog';
import { db } from '@/lib/db';
import { readOwnerKey } from '@/lib/owner';
import { clientIp, memoryRateLimit, rateLimit, tooManyMessage } from '@/lib/rate-limit';
import { moderateReview } from '@/lib/reviews';
import { getSettingsFresh } from '@/lib/settings';
import { emailSchema, formValues, reviewSchema, toFieldErrors, type FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

// ------------------------------------------------------------------ reviews

export type ReviewFormState = FormState & { status?: 'published' | 'pending' };

export async function submitReview(productId: string, _prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const values = formValues(formData, ['rating', 'fit', 'sizeBought', 'usualSize', 'title', 'body', 'name', 'email']);
  if (String(formData.get('website') ?? '') !== '') return { ok: true, status: 'pending', message: 'Thank you.' }; // honeypot
  if (!id.safeParse(productId).success) return { message: 'This product could not be found.', values };

  const parsed = reviewSchema.safeParse({
    rating: formData.get('rating'),
    fit: formData.get('fit') || 3,
    sizeBought: formData.get('sizeBought') ?? '',
    usualSize: formData.get('usualSize') ?? '',
    title: formData.get('title'),
    body: formData.get('body'),
    name: formData.get('name'),
    email: formData.get('email'),
    photos: formData.getAll('photos').map(String).filter(Boolean),
  });
  const agreed = formData.get('agree') === 'on';
  if (!parsed.success || !agreed) {
    const errors = parsed.success ? {} : toFieldErrors(parsed.error);
    if (!agreed) errors.agree = 'Confirm the review follows our guidelines';
    return { errors, values, message: 'Check the highlighted fields.' };
  }
  const data = parsed.data;

  const limit = await rateLimit('review', 5, 60 * 60);
  if (!limit.ok) return { message: tooManyMessage(limit.retryAfter), values };

  const product = await db.product.findFirst({ where: { id: productId, status: 'active' }, select: { id: true } });
  if (!product) return { message: 'This product could not be found.', values };

  const already = await db.review.count({ where: { productId, email: data.email } });
  if (already > 0) return { message: 'You’ve already reviewed this piece. Thank you.', values };

  const user = await getCurrentUser();
  // Verified buyer: an order for this product, not cancelled, under this email or this account.
  const bought = await db.orderItem.count({
    where: {
      productId,
      order: { status: { not: 'cancelled' }, OR: [{ email: data.email }, ...(user ? [{ userId: user.id }] : [])] },
    },
  });
  const verified = bought > 0;
  const settings = await getSettingsFresh();
  const verdict = moderateReview({ rating: data.rating, title: data.title, body: data.body, verified }, settings);

  await db.review.create({
    data: {
      productId,
      userId: user?.id ?? null,
      rating: data.rating,
      fit: data.fit,
      sizeBought: data.sizeBought,
      usualSize: data.usualSize,
      title: data.title,
      body: data.body,
      name: data.name,
      email: data.email,
      verified,
      status: verdict.status,
      flagReason: verdict.flagReason,
      photos: { create: data.photos.map((url, position) => ({ url, position })) },
    },
  });

  if (verdict.status === 'published') {
    revalidateTag(`reviews:${productId}`, 'max');
    revalidateTag(CATALOG_TAG, 'max');
  }
  return {
    ok: true,
    status: verdict.status,
    message:
      verdict.status === 'published'
        ? 'Your review is live. Thank you for taking the time.'
        : 'Thank you. Your review will appear once our team has read it, usually within a day.',
  };
}

export async function voteReview(reviewId: string, helpful: boolean): Promise<{ ok: boolean }> {
  if (!id.safeParse(reviewId).success) return { ok: false };
  const ip = await clientIp();
  if (!memoryRateLimit(`vote:${ip}`, 30, 60).ok) return { ok: false };
  const voterKey = (await readOwnerKey()) ?? `ip:${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;
  const review = await db.review.findFirst({ where: { id: reviewId, status: 'published' }, select: { id: true, productId: true } });
  if (!review) return { ok: false };
  try {
    await db.$transaction([
      db.reviewVote.create({ data: { reviewId, voterKey, helpful } }),
      db.review.update({ where: { id: reviewId }, data: helpful ? { helpfulYes: { increment: 1 } } : { helpfulNo: { increment: 1 } } }),
    ]);
  } catch {
    return { ok: false }; // already voted
  }
  revalidateTag(`reviews:${review.productId}`, 'max');
  return { ok: true };
}

// ------------------------------------------------------------------ newsletter & alerts

export async function subscribe(_prev: FormState, formData: FormData): Promise<FormState> {
  if (String(formData.get('website') ?? '') !== '') return { ok: true, message: 'You’re on the list.' };
  const parsed = emailSchema.safeParse(formData.get('email'));
  if (!parsed.success) return { errors: { email: parsed.error.issues[0]!.message }, values: formValues(formData, ['email']) };
  const limit = await rateLimit('subscribe', 8, 60 * 60);
  if (!limit.ok) return { message: tooManyMessage(limit.retryAfter) };
  const source = String(formData.get('source') ?? 'footer').slice(0, 20);
  await db.subscriber.upsert({ where: { email: parsed.data }, create: { email: parsed.data, source }, update: {} });
  // The same message whether or not the address was already subscribed (no enumeration).
  return { ok: true, message: 'You’re on the list. Look out for the next collection.' };
}

export async function requestStockAlert(variantId: string, email: string): Promise<{ ok: boolean; message: string }> {
  const parsedId = id.safeParse(variantId);
  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedId.success) return { ok: false, message: 'Choose a size first.' };
  if (!parsedEmail.success) return { ok: false, message: parsedEmail.error.issues[0]!.message };
  const limit = await rateLimit('stock-alert', 15, 60 * 60);
  if (!limit.ok) return { ok: false, message: tooManyMessage(limit.retryAfter) };
  const variant = await db.variant.findUnique({ where: { id: parsedId.data }, select: { id: true, colour: true, size: true } });
  if (!variant) return { ok: false, message: 'Choose a size first.' };
  await db.stockAlert.upsert({
    where: { variantId_email: { variantId: variant.id, email: parsedEmail.data } },
    create: { variantId: variant.id, email: parsedEmail.data },
    update: { notifiedAt: null },
  });
  return { ok: true, message: `We’ll email you when ${variant.colour}, ${variant.size} is back.` };
}
