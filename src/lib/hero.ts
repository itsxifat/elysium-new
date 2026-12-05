import 'server-only';
import { unstable_cache } from 'next/cache';
import { db } from './db';
import { SETTINGS_TAG, getSettings } from './settings';

export type HeroSlideView = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
  dark: boolean;
};

const SLIDE_FIELDS = { id: true, eyebrow: true, title: true, body: true, ctaLabel: true, ctaHref: true, image: true, dark: true } as const;

const cachedSlides = unstable_cache(
  () => db.heroSlide.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: SLIDE_FIELDS }),
  ['hero-slides-v2'],
  { tags: [SETTINGS_TAG], revalidate: 3600 },
);

/** Active hero slides in order. Cached; admin edits invalidate the settings tag. */
export async function getHeroSlides(): Promise<HeroSlideView[]> {
  const slides = await cachedSlides();
  if (slides.length) return slides;
  // No slides yet: show the single hero from store settings, as before the slider existed.
  const s = await getSettings();
  return [{ id: 'settings', eyebrow: s.heroEyebrow, title: s.heroTitle, body: '', ctaLabel: s.heroCtaLabel, ctaHref: s.heroCtaHref, image: s.heroImage, dark: false }];
}

/** Every slide, active or not, for the admin editor. */
export function getAllHeroSlides() {
  return db.heroSlide.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
}
