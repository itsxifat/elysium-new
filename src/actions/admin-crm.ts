'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { isDistrict, normalizeBdMobile } from '@/lib/bd';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, parseTags, type ActivityKind } from '@/lib/crm';
import { db } from '@/lib/db';
import type { FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

/** Logs a call, WhatsApp, visit or note against a contact. */
export async function addActivity(contactId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!id.safeParse(contactId).success) return { message: 'Contact not found.' };
  const kind = String(formData.get('kind') ?? 'note') as ActivityKind;
  const body = String(formData.get('body') ?? '')
    .trim()
    .slice(0, 2000);
  if (!ACTIVITY_KINDS.includes(kind)) return { errors: { kind: 'Choose what happened' } };
  if (!body) return { errors: { body: 'Write what was said or agreed' }, values: { kind } };
  await db.$transaction([
    db.crmActivity.create({ data: { contactId, kind, body, author: admin.name } }),
    db.contact.update({ where: { id: contactId }, data: { updatedAt: new Date() } }),
  ]);
  refresh();
  return { ok: true, message: `${ACTIVITY_LABELS[kind]} logged.` };
}

const contactSchema = z.object({
  name: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(20).default(''),
  district: z.string().trim().max(40).default(''),
  owner: z.string().trim().max(60).default(''),
  tags: z.string().max(400).default(''),
});

/** Saves a contact's details, tags and owner. Consent changes are logged as activities. */
export async function saveContact(contactId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!id.safeParse(contactId).success) return { message: 'Contact not found.' };
  const raw = Object.fromEntries(['name', 'phone', 'district', 'owner', 'tags'].map((k) => [k, String(formData.get(k) ?? '')]));
  const parsed = contactSchema.safeParse(raw);
  if (!parsed.success) return { message: 'Check the details and try again.', values: raw };
  const d = parsed.data;
  const errors: Record<string, string> = {};
  let phone = '';
  if (d.phone) {
    const n = normalizeBdMobile(d.phone);
    if (!n) errors.phone = 'Enter a Bangladeshi mobile number, like 01712-345678';
    else phone = n;
  }
  if (d.district && !isDistrict(d.district)) errors.district = 'Choose a district from the list';
  if (Object.keys(errors).length) return { errors, values: raw };

  const before = await db.contact.findUnique({ where: { id: contactId } });
  if (!before) return { message: 'Contact not found.' };
  const emailOptIn = formData.get('emailOptIn') === 'on';
  const smsOptIn = formData.get('smsOptIn') === 'on';
  const consent: string[] = [];
  if (before.emailOptIn !== emailOptIn) consent.push(emailOptIn ? 'Opted in to marketing email' : 'Opted out of marketing email');
  if (before.smsOptIn !== smsOptIn) consent.push(smsOptIn ? 'Opted in to marketing SMS' : 'Opted out of marketing SMS');

  await db.$transaction(async (tx) => {
    await tx.contact.update({
      where: { id: contactId },
      data: { name: d.name, phone, district: d.district, owner: d.owner, tags: parseTags(d.tags).join(','), emailOptIn, smsOptIn },
    });
    if (consent.length) {
      await tx.crmActivity.create({ data: { contactId, kind: 'note', body: `${consent.join('. ')}. Recorded by staff at the customer’s request.`, author: admin.name } });
    }
    // Keep the newsletter flag on a linked account in step with email consent.
    if (before.userId && before.emailOptIn !== emailOptIn) await tx.user.update({ where: { id: before.userId }, data: { newsletter: emailOptIn } });
    if (before.email && before.emailOptIn !== emailOptIn) {
      if (emailOptIn) await tx.subscriber.upsert({ where: { email: before.email }, create: { email: before.email, source: 'admin' }, update: {} });
      else await tx.subscriber.deleteMany({ where: { email: before.email } });
    }
  });
  refresh();
  return { ok: true, message: 'Contact saved.' };
}

const taskSchema = z.object({
  title: z.string().trim().min(2, { error: 'Say what needs doing' }).max(200),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Choose a due date' }),
  assignee: z.string().trim().max(60).default(''),
});

/** Creates a follow-up, optionally for a contact. Due dates are Dhaka calendar days. */
export async function createTask(contactId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (contactId && !id.safeParse(contactId).success) return { message: 'Contact not found.' };
  const raw = { title: String(formData.get('title') ?? ''), due: String(formData.get('due') ?? ''), assignee: String(formData.get('assignee') ?? '') };
  const parsed = taskSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values: raw };
  }
  // 18:00 Dhaka on the due day.
  const dueAt = new Date(`${parsed.data.due}T18:00:00+06:00`);
  await db.crmTask.create({ data: { contactId, title: parsed.data.title, dueAt, assignee: parsed.data.assignee || admin.name, author: admin.name } });
  refresh();
  return { ok: true, message: 'Follow-up added.' };
}

export async function setTaskDone(taskId: string, done: boolean) {
  const admin = await requireAdmin();
  if (!id.safeParse(taskId).success) return;
  const task = await db.crmTask.update({ where: { id: taskId }, data: { done, doneAt: done ? new Date() : null } });
  if (done && task.contactId) {
    await db.crmActivity.create({ data: { contactId: task.contactId, kind: 'note', body: `Follow-up done: ${task.title}`, author: admin.name } });
  }
  refresh();
}

export async function deleteTask(taskId: string) {
  await requireAdmin();
  if (!id.safeParse(taskId).success) return;
  await db.crmTask.deleteMany({ where: { id: taskId } });
  refresh();
}
