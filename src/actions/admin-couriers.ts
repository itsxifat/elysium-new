'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { API_FIELDS, COURIERS, COURIER_LABELS, PANEL_FIELDS, ZONE_SHORT, isCourier, type Courier } from '@/lib/courier-meta';
import { CLIENTS, CourierError, getAccountRow, getCourierConfig, routeOrder, routeZone, withAccount } from '@/lib/couriers';
import { fraudReport, type FraudReport } from '@/lib/couriers/fraud';
import { bookOrder, cancelBooking, syncShipments } from '@/lib/couriers/shipments';
import { DISTRICTS } from '@/lib/bd';
import { db } from '@/lib/db';
import { parseMoney } from '@/lib/money';
import { seal, unseal } from '@/lib/secrets';
import type { FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

// ---------------------------------------------------------------- accounts

async function runTest(provider: Courier) {
  try {
    const r = await withAccount(provider, (ctx) => CLIENTS[provider].test(ctx));
    const row = await db.courierAccount.findUniqueOrThrow({ where: { provider } });
    const stores = r.stores ?? [];
    // Keep the chosen store if it still exists; otherwise take the courier's default pickup store.
    const keep = stores.some((s) => s.id === row.storeId);
    const pick = keep ? null : (stores.find((s) => s.isDefault) ?? (stores.length === 1 ? stores[0] : null));
    await db.courierAccount.update({
      where: { provider },
      data: {
        checkedAt: new Date(),
        checkOk: true,
        checkMessage: r.message,
        ...(r.stores ? { stores } : {}),
        ...(pick ? { storeId: pick.id, storeName: pick.name } : {}),
        ...(!keep && !pick && r.stores ? { storeId: '', storeName: '' } : {}),
      },
    });
    return { ok: true, message: r.message };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'The connection test failed.';
    if (!(e instanceof CourierError)) console.error('[courier] test failed', provider, e);
    await db.courierAccount.update({ where: { provider }, data: { checkedAt: new Date(), checkOk: false, checkMessage: message.slice(0, 300) } });
    return { ok: false, message };
  }
}

export async function saveCourierAccount(provider: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!isCourier(provider)) return { message: 'Unknown courier.' };
  const row = await getAccountRow(provider);
  const old = await unseal<Record<string, string>>(row.secrets, {});
  const next = { ...old };
  const errors: Record<string, string> = {};

  let apiChanged = false;
  for (const f of [...API_FIELDS[provider], ...PANEL_FIELDS[provider]]) {
    const raw = String(formData.get(f.key) ?? '');
    const v = f.secret ? raw : raw.trim();
    if (v.length > 300) errors[f.key] = 'That’s too long';
    // A blank secret keeps the saved one; a blank plain field clears it.
    if (f.secret && !v) continue;
    if (next[f.key] !== v) {
      next[f.key] = v;
      if (API_FIELDS[provider].includes(f)) apiChanged = true;
    }
  }
  if (formData.get('clearPanel') === 'on') for (const f of PANEL_FIELDS[provider]) delete next[f.key];
  for (const f of PANEL_FIELDS[provider]) if (f.type === 'email' && next[f.key] && !z.email().safeParse(next[f.key]).success) errors[f.key] = 'Enter an email address';
  for (const f of API_FIELDS[provider]) if (f.type === 'email' && next[f.key] && !z.email().safeParse(next[f.key]).success) errors[f.key] = 'Enter an email address';
  if (provider === 'carrybee' && next.panelPhone && !/^(?:\+?88)?01[3-9]\d{8}$/.test(next.panelPhone.replace(/[\s-]/g, ''))) errors.panelPhone = 'Enter an 11-digit mobile number';

  const enabled = formData.get('enabled') === 'on';
  const sandbox = formData.get('sandbox') === 'on';
  const hasApi = API_FIELDS[provider].every((f) => next[f.key]);
  if (enabled && !hasApi) errors.enabled = `Add every ${COURIER_LABELS[provider]} API key before switching it on`;
  const stores = (Array.isArray(row.stores) ? row.stores : []) as { id: string; name: string }[];
  const storeId = String(formData.get('storeId') ?? row.storeId);
  const store = stores.find((s) => s.id === storeId);
  if (Object.keys(errors).length) return { errors, message: 'Check the highlighted fields.' };

  const secretsChanged = JSON.stringify(next) !== JSON.stringify(old);
  const resetSession = apiChanged || sandbox !== row.sandbox || secretsChanged;
  await db.courierAccount.update({
    where: { provider },
    data: {
      enabled,
      sandbox,
      ...(store ? { storeId: store.id, storeName: store.name } : {}),
      ...(secretsChanged ? { secrets: await seal(next), secretsAt: new Date() } : {}),
      ...(resetSession ? { session: '' } : {}),
      ...(apiChanged || sandbox !== row.sandbox ? { checkOk: null, checkMessage: '', checkedAt: null } : {}),
    },
  });
  let message = `${COURIER_LABELS[provider]} saved.`;
  let ok = true;
  if (hasApi && (apiChanged || sandbox !== row.sandbox || !row.checkOk)) {
    const t = await runTest(provider);
    message = t.ok ? `${COURIER_LABELS[provider]} saved · ${t.message}.` : `Saved, but the connection test failed: ${t.message}`;
    ok = t.ok;
  }
  refresh();
  return { ok, message };
}

export async function testCourier(provider: string): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!isCourier(provider)) return { ok: false, message: 'Unknown courier.' };
  const r = await runTest(provider);
  refresh();
  return r;
}

export async function setCourierEnabled(provider: string, enabled: boolean): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!isCourier(provider)) return { ok: false, message: 'Unknown courier.' };
  const row = await getAccountRow(provider);
  if (enabled) {
    const s = await unseal<Record<string, string>>(row.secrets, {});
    if (!API_FIELDS[provider].every((f) => s[f.key])) return { ok: false, message: `Add the ${COURIER_LABELS[provider]} API keys first.` };
  }
  await db.courierAccount.update({ where: { provider }, data: { enabled } });
  refresh();
  return { ok: true, message: `${COURIER_LABELS[provider]} switched ${enabled ? 'on' : 'off'}.` };
}

// ---------------------------------------------------------------- routing rules

const ZONES = ['dhaka', 'suburb', 'outside'];
const PAYMENTS = ['cod', 'prepaid'];
const METHODS = ['standard', 'express'];

export async function saveRule(ruleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (ruleId && !id.safeParse(ruleId).success) return { message: 'Rule not found.' };
  const errors: Record<string, string> = {};
  const name = String(formData.get('name') ?? '').trim();
  if (!name) errors.name = 'Name the rule, e.g. Inside Dhaka';
  if (name.length > 60) errors.name = 'Keep it under 60 characters';
  const only = (k: string, allowed: string[]) => [...new Set(formData.getAll(k).map(String))].filter((v) => allowed.includes(v));
  const zones = only('zones', ZONES);
  const payments = only('payments', PAYMENTS);
  const methods = only('methods', METHODS);
  const districts = only('districts', DISTRICTS);
  const minRaw = String(formData.get('minTotal') ?? '').trim();
  const maxRaw = String(formData.get('maxTotal') ?? '').trim();
  const minTotal = minRaw ? parseMoney(minRaw) : null;
  const maxTotal = maxRaw ? parseMoney(maxRaw) : null;
  if (minRaw && minTotal == null) errors.minTotal = 'Enter an amount';
  if (maxRaw && maxTotal == null) errors.maxTotal = 'Enter an amount';
  if (minTotal != null && maxTotal != null && maxTotal < minTotal) errors.maxTotal = 'Must be more than the minimum';

  const split = COURIERS.map((c) => ({ courier: c, share: Number.parseInt(String(formData.get(`share_${c}`) ?? '0'), 10) || 0 })).filter((s) => s.share > 0);
  const sum = split.reduce((n, s) => n + s.share, 0);
  if (split.some((s) => s.share > 100)) errors.split = 'Each share is a percentage, up to 100';
  else if (!split.length) errors.split = 'Give at least one courier a share';
  else if (sum !== 100) errors.split = `The shares add up to ${sum}%. Make them add up to 100%.`;
  if (Object.keys(errors).length) return { errors, message: 'Check the highlighted fields.' };

  const data = { name, zones, districts, payments, methods, minTotal, maxTotal, split };
  if (ruleId) {
    await db.courierRule.update({ where: { id: ruleId }, data });
  } else {
    const last = await db.courierRule.aggregate({ _max: { position: true } });
    await db.courierRule.create({ data: { ...data, position: (last._max.position ?? -1) + 1 } });
  }
  refresh();
  return { ok: true, message: ruleId ? 'Rule saved. Its split starts counting again from now.' : 'Rule added.' };
}

export async function deleteRule(ruleId: string) {
  await requireAdmin();
  if (!id.safeParse(ruleId).success) return;
  await db.courierRule.deleteMany({ where: { id: ruleId } });
  refresh();
}

export async function toggleRule(ruleId: string, enabled: boolean) {
  await requireAdmin();
  if (!id.safeParse(ruleId).success) return;
  // Raw update: switching a rule off and on shouldn't restart its split count (Prisma would stamp updatedAt).
  await db.$executeRaw`UPDATE "CourierRule" SET "enabled" = ${enabled} WHERE "id" = ${ruleId}`;
  refresh();
}

export async function moveRule(ruleId: string, dir: 'up' | 'down') {
  await requireAdmin();
  if (!id.safeParse(ruleId).success) return;
  const rules = await db.courierRule.findMany({ orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
  const i = rules.findIndex((r) => r.id === ruleId);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rules.length) return;
  [rules[i], rules[j]] = [rules[j]!, rules[i]!];
  // Raw updates: reordering shouldn't restart the rules' split counts.
  await db.$transaction(rules.map((r, n) => db.$executeRaw`UPDATE "CourierRule" SET "position" = ${n} WHERE "id" = ${r.id}`));
  refresh();
}

export async function saveRoutingSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  await getCourierConfig();
  const errors: Record<string, string> = {};
  const fallback = String(formData.get('fallback') ?? '');
  const suburbDistricts = [...new Set(formData.getAll('suburbDistricts').map(String))].filter((d) => DISTRICTS.includes(d) && d !== 'Dhaka');
  const suburbAreas = [
    ...new Set(
      String(formData.get('suburbAreas') ?? '')
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 200);
  if (suburbAreas.some((a) => a.length > 60)) errors.suburbAreas = 'Each area name should be under 60 characters';
  const grams = Number.parseInt(String(formData.get('pieceGrams') ?? ''), 10);
  if (!Number.isFinite(grams) || grams < 50 || grams > 10000) errors.pieceGrams = 'Between 50 and 10,000 grams';
  const bdKey = String(formData.get('bdCourierKey') ?? '').trim();
  if (bdKey.length > 300) errors.bdCourierKey = 'That’s too long';
  if (Object.keys(errors).length) return { errors, message: 'Check the highlighted fields.' };
  await db.courierConfig.update({
    where: { id: 1 },
    data: {
      fallback: isCourier(fallback) ? fallback : '',
      suburbDistricts,
      suburbAreas,
      pieceGrams: grams,
      ...(bdKey ? { bdCourierKey: await seal(bdKey) } : {}),
      ...(formData.get('clearBdCourier') === 'on' ? { bdCourierKey: '' } : {}),
    },
  });
  refresh();
  return { ok: true, message: 'Routing settings saved.' };
}

/** Where an order like this would go right now, for trying rules out before real orders use them. */
export async function previewRoute(input: { district: string; area: string; payment: string; method: string; total: string }): Promise<{ courier: string; reason: string; zone: string }> {
  await requireAdmin();
  const district = DISTRICTS.includes(input.district) ? input.district : 'Dhaka';
  const order = {
    shipRegion: district,
    shipCity: String(input.area ?? '').slice(0, 80),
    paymentType: input.payment === 'prepaid' ? 'bkash' : 'cod',
    shippingMethod: input.method === 'express' ? 'express' : 'standard',
    total: parseMoney(String(input.total ?? '')) ?? 0,
  };
  const [cfg, route] = await Promise.all([getCourierConfig(), routeOrder(order)]);
  return { courier: route.courier ? COURIER_LABELS[route.courier] : '', reason: route.reason, zone: ZONE_SHORT[routeZone(order, cfg)] };
}

// ---------------------------------------------------------------- orders

export async function bookWithCourier(orderId: string, choice: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!id.safeParse(orderId).success) return { ok: false, message: 'Order not found.' };
  if (choice !== 'auto' && !isCourier(choice)) return { ok: false, message: 'Choose a courier.' };
  const r = await bookOrder(orderId, choice, admin.name);
  refresh();
  return r.ok ? { ok: true, message: `Booked with ${COURIER_LABELS[r.courier]} · ${r.tracking}` } : { ok: false, message: r.message };
}

export async function refreshShipment(orderId: string): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!id.safeParse(orderId).success) return { ok: false, message: 'Order not found.' };
  const r = await syncShipments({ orderId, limit: 5 });
  refresh();
  if (r.errors.length) return { ok: false, message: r.errors[0]! };
  return { ok: true, message: r.changed ? 'Status updated.' : r.checked ? 'No change since the last check.' : 'This parcel’s journey is finished.' };
}

export async function cancelCourierBooking(orderId: string): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (!id.safeParse(orderId).success) return { ok: false, message: 'Order not found.' };
  const r = await cancelBooking(orderId, admin.name);
  refresh();
  return r;
}

export async function syncAllShipments(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const r = await syncShipments({ limit: 200 });
  refresh();
  const head = r.checked ? `Checked ${r.checked} ${r.checked === 1 ? 'parcel' : 'parcels'} · ${r.changed} changed.` : 'No parcels are on the way.';
  return { ok: !r.errors.length, message: r.errors.length ? `${head} ${r.errors.slice(0, 2).join(' ')}` : head };
}

// ---------------------------------------------------------------- fraud check

export async function checkFraud(phone: string, force: boolean, excludeOrderId?: string): Promise<FraudReport | null> {
  await requireAdmin();
  if (typeof phone !== 'string' || phone.length > 30) return null;
  if (excludeOrderId && !id.safeParse(excludeOrderId).success) excludeOrderId = undefined;
  return fraudReport(phone, force ? 'force' : 'stale', excludeOrderId);
}
