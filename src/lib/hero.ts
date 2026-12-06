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
  /** Tall version for phones, or empty: phones then show the wide image above the words. */
  mobileImage: string;
};

const SLIDE_FIELDS = { id: true, eyebrow: true, title: true, body: true, ctaLabel: true, ctaHref: true, image: true, mobileImage: true } as const;

const cachedSlides = unstable_cache(
  () => db.heroSlide.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: SLIDE_FIELDS }),
  ['hero-slides-v2'],
  { tags: [SETTINGS_TAG], revalidate: 3600 },
);

// The campaign images the store ships with have phone versions, so a slide that still uses one of
// them gets its phone version without anyone uploading it. Any other slide needs its own.
const PHONE_VERSION: Record<string, string> = {
  '/images/banners/hero.jpg': '/images/banners/hero-phone.jpg',
  '/images/banners/hero-winter.jpg': '/images/banners/hero-winter-phone.jpg',
  '/images/banners/hero-festive.jpg': '/images/banners/hero-festive-phone.jpg',
  '/images/banners/hero-essentials.jpg': '/images/banners/hero-essentials-phone.jpg',
};

/** Active hero slides in order. Cached; admin edits invalidate the settings tag. */
export async function getHeroSlides(): Promise<HeroSlideView[]> {
  const slides = await cachedSlides();
  if (slides.length) return slides.map((s) => ({ ...s, mobileImage: s.mobileImage || PHONE_VERSION[s.image] || '' }));
  // No slides yet: show the single hero from store settings, as before the slider existed.
  const s = await getSettings();
  return [{ id: 'settings', eyebrow: s.heroEyebrow, title: s.heroTitle, body: '', ctaLabel: s.heroCtaLabel, ctaHref: s.heroCtaHref, image: s.heroImage, mobileImage: PHONE_VERSION[s.heroImage] ?? '' }];
}

/** Every slide, active or not, for the admin editor. */
export function getAllHeroSlides() {
  return db.heroSlide.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
}
