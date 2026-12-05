import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type { StoreSettings } from '@prisma/client';
import { db } from './db';
import type { PricingSettings } from './pricing';

export const SETTINGS_TAG = 'settings';

async function loadSettings(): Promise<StoreSettings> {
  const found = await db.storeSettings.findUnique({ where: { id: 1 } });
  if (found) return found;
  return db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

const cachedSettings = unstable_cache(loadSettings, ['store-settings'], { tags: [SETTINGS_TAG], revalidate: 3600 });

/** Cached across requests; admin changes invalidate the tag. */
export const getSettings = cache(async (): Promise<StoreSettings> => {
  const s = await cachedSettings();
  // unstable_cache serialises to JSON; restore the Date.
  return { ...s, updatedAt: new Date(s.updatedAt) };
});

/** Always fresh, for checkout totals and admin screens. */
export async function getSettingsFresh(): Promise<StoreSettings> {
  return loadSettings();
}

export function pricingFrom(s: StoreSettings): PricingSettings {
  return {
    freeShippingThreshold: s.freeShippingThreshold,
    dhakaRate: s.dhakaRate,
    outsideDhakaRate: s.outsideDhakaRate,
    expressRate: s.expressRate,
    vatRateBps: s.vatRateBps,
  };
}
