'use server';

import { refresh, updateTag } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { SETTINGS_TAG } from '@/lib/settings';
import { imagePathSchema, type FormState } from '@/lib/validation';

// Home page hero slides. Every change invalidates the settings tag, so the cached home page
// picks it up on the next request.

const MAX_HERO_SLIDES = 8; // keep in step with HeroSlidesEditor

const slideId = z.string().regex(/^[a-z0-9]{10,40}$/);

const slideSchema = z.object({
  eyebrow: z.string().trim().min(1, { error: 'Enter a short label' }).max(40),
  title: z.string().trim().min(1, { error: 'Enter a title' }).max(48),
  body: z.string().trim().max(120),
  ctaLabel: z.string().trim().min(1, { error: 'Enter the button text' }).max(32),
  ctaHref: z.string().trim().regex(/^\/[a-z0-9\-/]*$/, { error: 'Use a store path like /collections/the-winter-edit' }),
  image: imagePathSchema,
  mobileImage: imagePathSchema,
  active: z.boolean(),
});

function changed() {
  updateTag(SETTINGS_TAG);
  refresh();
}

export async function saveHeroSlide(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const str = (k: string) => String(formData.get(k) ?? '');
  const parsed = slideSchema.safeParse({
    eyebrow: str('eyebrow'),
    title: str('title'),
    body: str('body'),
    ctaLabel: str('ctaLabel'),
    ctaHref: str('ctaHref'),
    image: str('image'),
    mobileImage: str('mobileImage'),
    active: formData.get('active') === 'on',
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message || 'Check this value';
    return { errors, message: 'Check the highlighted fields.' };
  }

  const id = str('id');
  if (id) {
    if (!slideId.safeParse(id).success) return { message: 'This slide no longer exists. Reload the page.' };
    const res = await db.heroSlide.updateMany({ where: { id }, data: parsed.data });
    if (!res.count) return { message: 'This slide no longer exists. Reload the page.' };
  } else {
    if ((await db.heroSlide.count()) >= MAX_HERO_SLIDES) return { message: `Keep the slideshow to ${MAX_HERO_SLIDES} slides or fewer.` };
    const last = await db.heroSlide.aggregate({ _max: { position: true } });
    await db.heroSlide.create({ data: { ...parsed.data, position: (last._max.position ?? -1) + 1 } });
  }
  changed();
  return { ok: true, message: id ? 'Slide saved. The home page updates immediately.' : 'Slide added to the end of the slideshow.' };
}

export async function deleteHeroSlide(id: string) {
  await requireAdmin();
  if (!slideId.safeParse(id).success) return;
  await db.heroSlide.deleteMany({ where: { id } });
  changed();
}

export async function toggleHeroSlide(id: string) {
  await requireAdmin();
  if (!slideId.safeParse(id).success) return;
  const s = await db.heroSlide.findUnique({ where: { id }, select: { active: true } });
  if (s) await db.heroSlide.update({ where: { id }, data: { active: !s.active } });
  changed();
}

/** Swaps a slide with its neighbour, then renumbers every slide 0..n-1. */
export async function moveHeroSlide(id: string, direction: 'up' | 'down') {
  await requireAdmin();
  if (!slideId.safeParse(id).success || (direction !== 'up' && direction !== 'down')) return;
  await db.$transaction(async (tx) => {
    const all = await tx.heroSlide.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
    const from = all.findIndex((s) => s.id === id);
    const to = direction === 'up' ? from - 1 : from + 1;
    if (from < 0 || to < 0 || to >= all.length) return;
    [all[from], all[to]] = [all[to]!, all[from]!];
    for (const [position, s] of all.entries()) await tx.heroSlide.update({ where: { id: s.id }, data: { position } });
  });
  changed();
}
