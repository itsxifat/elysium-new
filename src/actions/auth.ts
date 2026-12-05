'use server';

import { redirect } from 'next/navigation';
import { createSession, destroySession, hashPassword, verifyAgainstDummy, verifyPassword } from '@/lib/auth';
import { db } from '@/lib/db';
import { mergeGuestInto } from '@/lib/owner';
import { rateLimit, tooManyMessage } from '@/lib/rate-limit';
import { safeNextPath } from '@/lib/utils';
import { formValues, loginSchema, registerSchema, toFieldErrors, type FormState } from '@/lib/validation';

const GENERIC = 'That email and password don’t match an account. Check them and try again.';

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ['email']);
  const parsed = loginSchema.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values };

  const byIp = await rateLimit('login-ip', 20, 15 * 60);
  const byEmail = await rateLimit('login-email', 8, 15 * 60, parsed.data.email);
  if (!byIp.ok || !byEmail.ok) return { message: tooManyMessage(Math.max(byIp.retryAfter, byEmail.retryAfter)), values };

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    await verifyAgainstDummy(parsed.data.password); // same timing whether or not the account exists
    return { message: GENERIC, values };
  }
  if (!(await verifyPassword(parsed.data.password, user.passwordHash))) return { message: GENERIC, values };

  await mergeGuestInto(user.id);
  await createSession(user.id);
  const fallback = user.role === 'admin' ? '/admin' : '/account';
  redirect(safeNextPath(String(formData.get('next') ?? ''), fallback));
}

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ['name', 'email']);
  if (String(formData.get('company') ?? '') !== '') return { message: 'Something went wrong. Please try again.', values }; // honeypot
  const parsed = registerSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values };

  const limit = await rateLimit('register', 6, 60 * 60);
  if (!limit.ok) return { message: tooManyMessage(limit.retryAfter), values };

  const exists = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
  if (exists) {
    return { errors: { email: 'An account already uses this email. Sign in instead, or use another address.' }, values };
  }
  const newsletter = formData.get('newsletter') === 'on';
  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      newsletter,
    },
  });
  if (newsletter) {
    await db.subscriber.upsert({ where: { email: user.email }, create: { email: user.email, source: 'account' }, update: {} });
  }
  // Earlier guest orders are deliberately NOT linked by email: without email verification,
  // anyone could register with someone else's address and read their order history.
  await mergeGuestInto(user.id);
  await createSession(user.id);
  redirect(safeNextPath(String(formData.get('next') ?? ''), '/account'));
}

export async function logout() {
  await destroySession();
  redirect('/');
}
