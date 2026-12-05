'use server';

import { Prisma } from '@prisma/client';
import { refresh, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { moveStock } from '@/lib/inventory';
import { CATALOG_TAG, REVIEWS_TAG, productTag } from '@/lib/catalog';
import { db } from '@/lib/db';
import { parseMoney } from '@/lib/money';
import { SETTINGS_TAG } from '@/lib/settings';
import { CATEGORIES } from '@/lib/taxonomy';
import { slugify } from '@/lib/utils';
import { IMAGE_PATH, imagePathSchema, type FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);
class StockConflict extends Error {}
const ids = z.array(id).min(1).max(500);

// ------------------------------------------------------------------ products

const variantSchema = z.object({
  id: z.string().max(40).optional(),
  colour: z.string().trim().min(1, { error: 'Every variant needs a colour' }).max(40),
  colourHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, { error: 'Colour swatches must be hex, like #111111' }),
  size: z.string().trim().min(1, { error: 'Every variant needs a size' }).max(20),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,40}$/, { error: 'Variant SKUs use letters, numbers and dashes' }),
  stock: z.coerce.number().int().min(0).max(100000),
  // The balance the editor loaded: the save applies the difference, so sales in between aren't lost.
  stockWas: z.coerce.number().int().min(0).max(100000).default(0),
});
const imageSchema = z.object({
  url: z.string().regex(IMAGE_PATH),
  alt: z.string().trim().max(160).default(''),
  colour: z.string().trim().max(40).default(''),
});

const productSchema = z.object({
  name: z.string().trim().min(2, { error: 'Add a product name' }).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'Use lowercase letters, numbers and single dashes' })
    .max(80),
  description: z.string().trim().max(4000).default(''),
  details: z.string().trim().max(2000).default(''),
  sizeFit: z.string().trim().max(1000).default(''),
  composition: z.string().trim().max(500).default(''),
  care: z.string().trim().max(500).default(''),
  price: z.number({ error: 'Enter a price' }).int().min(100, { error: 'Price must be at least ৳1' }).max(100_000_000, { error: 'Price is too high' }),
  compareAt: z.number().int().positive().nullable(),
  cost: z.number().int().nonnegative().nullable(),
  status: z.enum(['active', 'draft', 'archived']),
  gender: z.enum(['women', 'men', 'unisex']),
  category: z.string().refine((c) => CATEGORIES.some((x) => x.label === c), { error: 'Choose a category' }),
  subcategory: z.string().max(40).default(''),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,40}$/, { error: 'Use letters, numbers and dashes' }),
  tags: z.string().trim().max(300).default(''),
  badge: z.string().trim().max(20).default(''),
  seoTitle: z.string().trim().max(70, { error: 'Keep SEO titles under 70 characters' }).default(''),
  seoDescription: z.string().trim().max(170, { error: 'Keep meta descriptions under 170 characters' }).default(''),
  collections: z.array(id).max(20).default([]),
  supplierId: z.union([z.literal(''), id]).default(''),
  variants: z.array(variantSchema).min(1, { error: 'Add at least one variant' }).max(200),
  images: z.array(imageSchema).max(30).default([]),
});

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value ?? '[]'));
  } catch {
    return [];
  }
}

export async function saveProduct(productId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const name = String(formData.get('name') ?? '');
  const parsed = productSchema.safeParse({
    name,
    slug: String(formData.get('slug') ?? '') || slugify(name),
    description: formData.get('description') ?? '',
    details: formData.get('details') ?? '',
    sizeFit: formData.get('sizeFit') ?? '',
    composition: formData.get('composition') ?? '',
    care: formData.get('care') ?? '',
    price: parseMoney(String(formData.get('price') ?? '')) ?? undefined,
    compareAt: parseMoney(String(formData.get('compareAt') ?? '')),
    cost: parseMoney(String(formData.get('cost') ?? '')),
    status: formData.get('status'),
    gender: formData.get('gender'),
    category: formData.get('category'),
    subcategory: formData.get('subcategory') ?? '',
    sku: formData.get('sku'),
    tags: formData.get('tags') ?? '',
    badge: formData.get('badge') ?? '',
    seoTitle: formData.get('seoTitle') ?? '',
    seoDescription: formData.get('seoDescription') ?? '',
    collections: formData.getAll('collections').map(String),
    supplierId: String(formData.get('supplierId') ?? ''),
    variants: parseJson(formData.get('variants')),
    images: parseJson(formData.get('images')),
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] === 'variants' ? 'variants' : issue.path[0] === 'images' ? 'images' : String(issue.path[0] ?? '_form');
      errors[key] ??= issue.message;
    }
    return { errors, message: 'Check the highlighted fields.' };
  }
  const d = parsed.data;
  const cat = CATEGORIES.find((c) => c.label === d.category)!;
  if (d.subcategory && !(cat.subs as readonly string[]).includes(d.subcategory)) return { errors: { subcategory: 'Choose a type from this category' } };
  if (d.compareAt != null && d.compareAt <= d.price) return { errors: { compareAt: 'Compare-at price must be higher than the price' } };
  const combos = new Set(d.variants.map((v) => `${v.colour.toLowerCase()}|${v.size.toLowerCase()}`));
  if (combos.size !== d.variants.length) return { errors: { variants: 'Each colour and size combination can only appear once' } };
  if (new Set(d.variants.map((v) => v.sku)).size !== d.variants.length) return { errors: { variants: 'Variant SKUs must be unique' } };

  const data = {
    name: d.name,
    slug: d.slug,
    description: d.description,
    details: d.details,
    sizeFit: d.sizeFit,
    composition: d.composition,
    care: d.care,
    price: d.price,
    compareAt: d.compareAt,
    cost: d.cost,
    status: d.status,
    gender: d.gender,
    category: d.category,
    subcategory: d.subcategory,
    sku: d.sku,
    tags: d.tags,
    badge: d.badge,
    seoTitle: d.seoTitle,
    seoDescription: d.seoDescription,
    supplierId: d.supplierId || null,
  };

  let savedId = productId;
  let oldSlug: string | null = null;
  try {
    await db.$transaction(async (tx) => {
      // Stock changes go through the ledger as movements, never as direct writes.
      const applyStock = async (variantId: string, change: number) => {
        if (!change) return;
        const r = await moveStock(tx, { variantId, change, reason: 'adjustment', note: 'Product editor', author: admin.name });
        if (!r) throw new StockConflict();
      };
      if (productId) {
        const existing = await tx.product.findUnique({ where: { id: productId }, include: { variants: true } });
        if (!existing) throw new Error('missing');
        oldSlug = existing.slug;
        await tx.product.update({ where: { id: productId }, data: { ...data, collections: { set: d.collections.map((c) => ({ id: c })) } } });
        const keep = new Set(d.variants.map((v) => v.id).filter(Boolean));
        // Variants with sales history are kept (archived by zero stock) rather than deleted.
        await tx.variant.deleteMany({ where: { productId, id: { notIn: [...keep] as string[] } } });
        for (const [position, v] of d.variants.entries()) {
          const prev = v.id ? existing.variants.find((x) => x.id === v.id) : undefined;
          const fields = { colour: v.colour, colourHex: v.colourHex, size: v.size, sku: v.sku, position };
          if (prev) {
            await tx.variant.update({ where: { id: prev.id }, data: fields });
            await applyStock(prev.id, v.stock - v.stockWas);
          } else {
            const created = await tx.variant.create({ data: { ...fields, productId, stock: 0 } });
            if (v.stock) await moveStock(tx, { variantId: created.id, change: v.stock, reason: 'initial', author: admin.name });
          }
        }
        await tx.productImage.deleteMany({ where: { productId } });
      } else {
        const created = await tx.product.create({ data: { ...data, collections: { connect: d.collections.map((c) => ({ id: c })) } } });
        savedId = created.id;
        for (const [position, v] of d.variants.entries()) {
          const nv = await tx.variant.create({ data: { productId: created.id, colour: v.colour, colourHex: v.colourHex, size: v.size, sku: v.sku, stock: 0, position } });
          if (v.stock) await moveStock(tx, { variantId: nv.id, change: v.stock, reason: 'initial', author: admin.name });
        }
      }
      if (d.images.length) {
        await tx.productImage.createMany({ data: d.images.map((im, position) => ({ ...im, productId: savedId!, position })) });
      }
    });
  } catch (e) {
    if (e instanceof StockConflict) return { errors: { variants: 'Stock sold since you opened this page would go below zero. Reload and try again.' } };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = String((e.meta?.target as string[] | string | undefined) ?? '');
      if (target.includes('slug')) return { errors: { slug: 'Another product already uses this URL' }, message: 'Check the highlighted fields.' };
      if (target.includes('sku') && target.includes('Variant')) return { errors: { variants: 'A variant SKU is already used by another product' } };
      if (target.includes('sku')) return { errors: { sku: 'Another product already uses this SKU' }, message: 'Check the highlighted fields.' };
      return { errors: { variants: 'A variant SKU or colour/size combination is already in use' } };
    }
    console.error('[admin] saveProduct failed', e);
    return { message: 'The product couldn’t be saved. Please try again.' };
  }

  updateTag(CATALOG_TAG);
  updateTag(productTag(d.slug));
  if (oldSlug && oldSlug !== d.slug) updateTag(productTag(oldSlug));
  if (!productId) redirect(`/admin/products/${savedId}?created=1`);
  return { ok: true, message: d.status === 'active' ? 'Saved and live on the store.' : 'Saved.' };
}

export async function setProductStatus(productIds: string[], status: 'active' | 'draft' | 'archived') {
  await requireAdmin();
  const parsed = ids.safeParse(productIds);
  if (!parsed.success || !['active', 'draft', 'archived'].includes(status)) return;
  const products = await db.product.findMany({ where: { id: { in: parsed.data } }, select: { slug: true } });
  await db.product.updateMany({ where: { id: { in: parsed.data } }, data: { status } });
  updateTag(CATALOG_TAG);
  for (const p of products) updateTag(productTag(p.slug));
}

export async function duplicateProduct(productId: string) {
  await requireAdmin();
  if (!id.safeParse(productId).success) return;
  const p = await db.product.findUnique({ where: { id: productId }, include: { variants: true, images: true, collections: { select: { id: true } } } });
  if (!p) return;
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  const copy = await db.product.create({
    data: {
      name: `${p.name} (copy)`,
      slug: `${p.slug}-copy-${suffix.toLowerCase()}`,
      description: p.description,
      details: p.details,
      sizeFit: p.sizeFit,
      composition: p.composition,
      care: p.care,
      price: p.price,
      compareAt: p.compareAt,
      cost: p.cost,
      status: 'draft',
      gender: p.gender,
      category: p.category,
      subcategory: p.subcategory,
      sku: `${p.sku}-${suffix}`.slice(0, 40),
      tags: p.tags,
      supplierId: p.supplierId,
      collections: { connect: p.collections },
      variants: { create: p.variants.map((v) => ({ colour: v.colour, colourHex: v.colourHex, size: v.size, sku: `${v.sku}-${suffix}`.slice(0, 40), stock: 0, position: v.position })) },
      images: { create: p.images.map((i) => ({ url: i.url, alt: i.alt, colour: i.colour, position: i.position })) },
    },
  });
  redirect(`/admin/products/${copy.id}`);
}

// ------------------------------------------------------------------ reviews

async function touchReviews(reviewIds: string[]) {
  const products = await db.review.findMany({ where: { id: { in: reviewIds } }, select: { productId: true }, distinct: ['productId'] });
  updateTag(REVIEWS_TAG);
  updateTag(CATALOG_TAG);
  for (const p of products) updateTag(`reviews:${p.productId}`);
}

export async function setReviewStatus(reviewIds: string[], status: 'published' | 'hidden' | 'pending') {
  await requireAdmin();
  const parsed = ids.safeParse(reviewIds);
  if (!parsed.success || !['published', 'hidden', 'pending'].includes(status)) return;
  await db.review.updateMany({ where: { id: { in: parsed.data } }, data: { status, ...(status === 'published' ? { flagReason: '' } : {}) } });
  await touchReviews(parsed.data);
}

export async function replyToReview(reviewId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!id.safeParse(reviewId).success) return { message: 'Review not found.' };
  const reply = String(formData.get('reply') ?? '').trim().slice(0, 1500);
  await db.review.update({ where: { id: reviewId }, data: { reply, repliedAt: reply ? new Date() : null } });
  await touchReviews([reviewId]);
  return { ok: true, message: reply ? 'Reply published with the review.' : 'Reply removed.' };
}

export async function deleteReview(reviewId: string) {
  await requireAdmin();
  if (!id.safeParse(reviewId).success) return;
  const r = await db.review.findUnique({ where: { id: reviewId }, select: { productId: true } });
  if (!r) return;
  await db.review.delete({ where: { id: reviewId } });
  updateTag(REVIEWS_TAG);
  updateTag(`reviews:${r.productId}`);
  updateTag(CATALOG_TAG);
}

export async function saveReviewRules(formData: FormData) {
  await requireAdmin();
  await db.storeSettings.update({
    where: { id: 1 },
    data: {
      reviewAutoPublish: formData.get('reviewAutoPublish') === 'on',
      reviewHoldLinks: formData.get('reviewHoldLinks') === 'on',
      reviewHoldService: formData.get('reviewHoldService') === 'on',
    },
  });
  updateTag(SETTINGS_TAG);
}

// ------------------------------------------------------------------ discounts

const discountSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,32}$/, { error: 'Use 3–32 letters, numbers, dashes or underscores' }),
  description: z.string().trim().max(120).default(''),
  type: z.enum(['percent', 'fixed', 'shipping']),
  value: z.number().int().min(0),
  minSubtotal: z.number().int().min(0),
  usageLimit: z.number().int().positive().nullable(),
  startsAt: z.date().nullable(),
  endsAt: z.date().nullable(),
});

function dateOrNull(v: FormDataEntryValue | null) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const d = new Date(`${s}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function createDiscount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const type = String(formData.get('type') ?? 'percent');
  const rawValue = String(formData.get('value') ?? '');
  const parsed = discountSchema.safeParse({
    code: formData.get('code'),
    description: formData.get('description') ?? '',
    type,
    value: type === 'percent' ? Math.round(Number(rawValue)) : type === 'fixed' ? (parseMoney(rawValue) ?? -1) : 0,
    minSubtotal: parseMoney(String(formData.get('minSubtotal') ?? '')) ?? 0,
    usageLimit: formData.get('usageLimit') ? Math.round(Number(formData.get('usageLimit'))) : null,
    startsAt: dateOrNull(formData.get('startsAt')),
    endsAt: dateOrNull(formData.get('endsAt')),
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values: Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)])) };
  }
  const d = parsed.data;
  if (d.type === 'percent' && (d.value < 1 || d.value > 90)) return { errors: { value: 'Percent discounts are 1–90%' } };
  if (d.type === 'fixed' && d.value < 100) return { errors: { value: 'Enter an amount of at least ৳1' } };
  if (d.endsAt && d.startsAt && d.endsAt < d.startsAt) return { errors: { endsAt: 'End date must be after the start date' } };
  try {
    await db.discount.create({ data: { ...d, endsAt: d.endsAt ? new Date(d.endsAt.getTime() + 86_399_000) : null } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { errors: { code: 'That code already exists' } };
    throw e;
  }
  refresh();
  return { ok: true, message: `${d.code} created.` };
}

export async function toggleDiscount(discountId: string) {
  await requireAdmin();
  if (!id.safeParse(discountId).success) return;
  const d = await db.discount.findUnique({ where: { id: discountId } });
  if (d) await db.discount.update({ where: { id: d.id }, data: { active: !d.active } });
  refresh();
}

export async function deleteDiscount(discountId: string) {
  await requireAdmin();
  if (!id.safeParse(discountId).success) return;
  await db.discount.deleteMany({ where: { id: discountId } });
  refresh();
}

// ------------------------------------------------------------------ settings

const settingsSchema = z.object({
  storeName: z.string().trim().min(1).max(60),
  careEmail: z.union([z.literal(''), z.email({ error: 'Enter a valid email' })]),
  carePhone: z.string().trim().max(30).regex(/^[0-9+()\-. ]*$/, { error: 'Enter a valid phone number' }),
  careHours: z.string().trim().max(80),
  freeShippingThreshold: z.number().int().min(0, { error: 'Enter an amount' }),
  dhakaRate: z.number().int().min(0, { error: 'Enter an amount' }),
  outsideDhakaRate: z.number().int().min(0, { error: 'Enter an amount' }),
  expressRate: z.number().int().min(0, { error: 'Enter an amount' }),
  vatRateBps: z.number().int().min(0).max(3000, { error: 'Enter a rate between 0 and 30%' }),
  vatNumber: z.string().trim().regex(/^[0-9-]{0,20}$/, { error: 'Use digits only' }),
  codEnabled: z.boolean(),
  codMaxTotal: z.number().int().min(0, { error: 'Enter an amount' }),
  bkashEnabled: z.boolean(),
  nagadEnabled: z.boolean(),
  cardEnabled: z.boolean(),
  returnWindowDays: z.number().int().min(0).max(365),
  announcement: z.string().trim().max(140),
  heroEyebrow: z.string().trim().min(1).max(60),
  heroTitle: z.string().trim().min(1).max(60),
  heroCtaLabel: z.string().trim().min(1).max(40),
  heroCtaHref: z.string().trim().regex(/^\/[a-z0-9\-/]*$/, { error: 'Use a store path like /collections/collection-01' }),
  heroImage: imagePathSchema,
  lookbookImage: imagePathSchema,
  womenImage: imagePathSchema,
  menImage: imagePathSchema,
});

export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const money = (k: string) => parseMoney(String(formData.get(k) ?? '')) ?? -1;
  const str = (k: string) => String(formData.get(k) ?? '');
  const parsed = settingsSchema.safeParse({
    storeName: formData.get('storeName'),
    careEmail: str('careEmail').trim(),
    carePhone: str('carePhone'),
    careHours: str('careHours'),
    freeShippingThreshold: money('freeShippingThreshold'),
    dhakaRate: money('dhakaRate'),
    outsideDhakaRate: money('outsideDhakaRate'),
    expressRate: money('expressRate'),
    vatRateBps: Math.round(Number(formData.get('vatRate') ?? 0) * 100),
    vatNumber: str('vatNumber'),
    codEnabled: formData.get('codEnabled') === 'on',
    codMaxTotal: money('codMaxTotal'),
    bkashEnabled: formData.get('bkashEnabled') === 'on',
    nagadEnabled: formData.get('nagadEnabled') === 'on',
    cardEnabled: formData.get('cardEnabled') === 'on',
    returnWindowDays: Math.round(Number(formData.get('returnWindowDays') ?? 7)),
    announcement: str('announcement'),
    heroEyebrow: formData.get('heroEyebrow'),
    heroTitle: formData.get('heroTitle'),
    heroCtaLabel: formData.get('heroCtaLabel'),
    heroCtaHref: formData.get('heroCtaHref'),
    heroImage: str('heroImage'),
    lookbookImage: str('lookbookImage'),
    womenImage: str('womenImage'),
    menImage: str('menImage'),
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0]) === 'vatRateBps' ? 'vatRate' : String(i.path[0])] ??= i.message || 'Check this value';
    return { errors, message: 'Check the highlighted fields.' };
  }
  if (!parsed.data.codEnabled && !parsed.data.bkashEnabled && !parsed.data.nagadEnabled && !parsed.data.cardEnabled) {
    return { message: 'Keep at least one payment method switched on, or customers can’t check out.' };
  }
  await db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.data }, update: parsed.data });
  updateTag(SETTINGS_TAG);
  return { ok: true, message: 'Settings saved. The storefront updates immediately.' };
}
