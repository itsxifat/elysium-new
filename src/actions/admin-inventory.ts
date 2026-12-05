'use server';

import { Prisma } from '@prisma/client';
import { refresh, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { CATALOG_TAG, productTag } from '@/lib/catalog';
import { db } from '@/lib/db';
import { MANUAL_REASONS, moveStock, setStockLevel, type MovementReason } from '@/lib/inventory';
import { parseMoney } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import { reorderSuggestions } from '@/lib/reorder';
import type { FormState } from '@/lib/validation';

const id = z.string().min(10).max(40).regex(/^[a-z0-9]+$/);

/** Availability changed: storefront pages that show "sold out" need refreshing. */
async function touchProducts(variantIds: string[]) {
  const products = await db.product.findMany({ where: { variants: { some: { id: { in: variantIds } } } }, select: { slug: true } });
  updateTag(CATALOG_TAG);
  for (const p of products) updateTag(productTag(p.slug));
}

// ------------------------------------------------------------------ stock adjustments

export type AdjustState = FormState & { stock?: number; notified?: number };

/**
 * A manual stock change, always through the ledger: goods received, a stock count, damage or a
 * correction. Counts set an absolute level; the others add or remove.
 */
export async function adjustStock(variantId: string, _prev: AdjustState, formData: FormData): Promise<AdjustState> {
  const admin = await requireAdmin();
  if (!id.safeParse(variantId).success) return { message: 'Variant not found.' };
  const reason = String(formData.get('reason') ?? '') as MovementReason;
  const qty = Math.floor(Number(formData.get('quantity')));
  const direction = formData.get('direction') === 'remove' ? -1 : 1;
  const note = String(formData.get('note') ?? '')
    .trim()
    .slice(0, 200);
  if (!MANUAL_REASONS.includes(reason)) return { errors: { reason: 'Choose a reason' } };
  if (!Number.isFinite(qty) || qty < 0 || qty > 100_000 || (reason !== 'count' && qty === 0)) return { errors: { quantity: 'Enter a quantity' } };
  if (reason === 'adjustment' && !note) return { errors: { note: 'Say why, so the change can be traced' } };

  const result = await db.$transaction(async (tx) => {
    if (reason === 'count') return setStockLevel(tx, { variantId, stock: qty, reason, note, author: admin.name });
    const change = reason === 'damage' ? -qty : reason === 'receive' ? qty : direction * qty;
    return moveStock(tx, { variantId, change, reason, note, author: admin.name });
  });
  if (!result) return { errors: { quantity: 'There isn’t that much in stock' } };
  if ((result.before <= 0) !== (result.after <= 0)) await touchProducts([variantId]);
  refresh();
  return { ok: true, stock: result.after, notified: result.notified, message: result.notified ? `Saved · ${result.notified} waiting customers notified` : 'Saved' };
}

export async function saveReorderSettings(variantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!id.safeParse(variantId).success) return { message: 'Variant not found.' };
  const point = Math.floor(Number(formData.get('reorderPoint')));
  const qty = Math.floor(Number(formData.get('reorderQty')));
  if (!Number.isFinite(point) || point < 0 || point > 10_000) return { errors: { reorderPoint: 'Use 0–10,000' } };
  if (!Number.isFinite(qty) || qty < 1 || qty > 10_000) return { errors: { reorderQty: 'Use 1–10,000' } };
  await db.variant.update({ where: { id: variantId }, data: { reorderPoint: point, reorderQty: qty } });
  refresh();
  return { ok: true, message: 'Saved' };
}

// ------------------------------------------------------------------ suppliers

const supplierSchema = z.object({
  name: z.string().trim().min(2, { error: 'Add the supplier’s name' }).max(120),
  contactName: z.string().trim().max(120).default(''),
  email: z.union([z.literal(''), z.email({ error: 'Enter a valid email' })]).default(''),
  phone: z.string().trim().max(30).default(''),
  address: z.string().trim().max(300).default(''),
  leadTimeDays: z.coerce.number({ error: 'Enter days' }).int().min(1, { error: 'At least 1 day' }).max(365),
  notes: z.string().trim().max(1000).default(''),
});

export async function saveSupplier(supplierId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (supplierId && !id.safeParse(supplierId).success) return { message: 'Supplier not found.' };
  const raw = Object.fromEntries(['name', 'contactName', 'email', 'phone', 'address', 'leadTimeDays', 'notes'].map((k) => [k, String(formData.get(k) ?? '')]));
  const parsed = supplierSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values: raw, message: 'Check the highlighted fields.' };
  }
  try {
    if (supplierId) await db.supplier.update({ where: { id: supplierId }, data: parsed.data });
    else await db.supplier.create({ data: parsed.data });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { errors: { name: 'A supplier with this name already exists' }, values: raw };
    throw e;
  }
  if (!supplierId) redirect('/admin/suppliers');
  refresh();
  return { ok: true, message: 'Supplier saved.' };
}

// ------------------------------------------------------------------ purchase orders

async function nextPoNumber(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<{ n: number }[]>`
    UPDATE "StoreSettings" SET "nextPoNumber" = "nextPoNumber" + 1 WHERE "id" = 1 RETURNING "nextPoNumber" - 1 AS n`;
  if (!rows.length) throw new Error('Store settings missing');
  return `PO-${rows[0]!.n}`;
}

const lineSchema = z.object({ variantId: id, quantity: z.coerce.number().int().min(1).max(100_000), unitCost: z.coerce.number().int().min(0).max(100_000_000) });

/** Creates a draft purchase order from the reorder suggestions for one supplier. */
export async function draftFromSuggestions(supplierId: string) {
  const admin = await requireAdmin();
  if (!id.safeParse(supplierId).success) return;
  const lines = (await reorderSuggestions()).filter((r) => r.supplierId === supplierId && r.suggest > 0);
  if (!lines.length) return;
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return;
  const po = await db.$transaction(async (tx) => {
    const number = await nextPoNumber(tx);
    return tx.purchaseOrder.create({
      data: {
        number,
        supplierId,
        author: admin.name,
        note: 'Drafted from reorder suggestions',
        expectedAt: new Date(Date.now() + supplier.leadTimeDays * 86_400_000),
        lines: { create: lines.map((l) => ({ variantId: l.id, quantity: l.suggest, unitCost: l.cost })) },
      },
    });
  });
  redirect(`/admin/purchase-orders/${po.number}`);
}

/** Creates a purchase order from the "new purchase order" form. */
export async function createPurchaseOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const supplierId = String(formData.get('supplierId') ?? '');
  if (!id.safeParse(supplierId).success) return { errors: { supplierId: 'Choose a supplier' } };
  let lines: z.infer<typeof lineSchema>[];
  try {
    const parsed = z.array(lineSchema).min(1).max(300).safeParse(JSON.parse(String(formData.get('lines') ?? '[]')));
    if (!parsed.success) return { errors: { lines: 'Add at least one item with a quantity' } };
    lines = parsed.data;
  } catch {
    return { errors: { lines: 'Add at least one item with a quantity' } };
  }
  if (new Set(lines.map((l) => l.variantId)).size !== lines.length) return { errors: { lines: 'Each variant can only appear once' } };
  const expected = String(formData.get('expectedAt') ?? '');
  const note = String(formData.get('note') ?? '')
    .trim()
    .slice(0, 500);
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return { errors: { supplierId: 'Choose a supplier' } };
  const po = await db.$transaction(async (tx) => {
    const number = await nextPoNumber(tx);
    return tx.purchaseOrder.create({
      data: {
        number,
        supplierId,
        note,
        author: admin.name,
        expectedAt: /^\d{4}-\d{2}-\d{2}$/.test(expected) ? new Date(`${expected}T12:00:00+06:00`) : new Date(Date.now() + supplier.leadTimeDays * 86_400_000),
        lines: { create: lines },
      },
    });
  });
  redirect(`/admin/purchase-orders/${po.number}`);
}

/** Edits a draft's quantities and costs (a zero quantity removes the line). */
export async function saveDraftLines(poId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!id.safeParse(poId).success) return { message: 'Purchase order not found.' };
  const po = await db.purchaseOrder.findUnique({ where: { id: poId }, include: { lines: true } });
  if (!po || po.status !== 'draft') return { message: 'Only drafts can be edited.' };
  await db.$transaction(async (tx) => {
    for (const l of po.lines) {
      const q = Math.floor(Number(formData.get(`qty-${l.id}`)));
      const cost = parseMoney(String(formData.get(`cost-${l.id}`) ?? ''));
      if (!Number.isFinite(q) || q <= 0) await tx.purchaseOrderLine.delete({ where: { id: l.id } });
      else await tx.purchaseOrderLine.update({ where: { id: l.id }, data: { quantity: Math.min(q, 100_000), unitCost: cost ?? l.unitCost } });
    }
  });
  refresh();
  return { ok: true, message: 'Draft saved.' };
}

/**
 * draft → ordered; cancel an order that hasn't been received; or close a part-delivered order whose
 * rest will never come. Each change only applies from the status it expects, so double clicks and
 * two admins at once can't skip a step.
 */
export async function setPurchaseOrderStatus(poId: string, status: 'ordered' | 'cancelled' | 'closed') {
  await requireAdmin();
  if (!id.safeParse(poId).success || !['ordered', 'cancelled', 'closed'].includes(status)) return;
  if (status === 'ordered') {
    await db.purchaseOrder.updateMany({ where: { id: poId, status: 'draft', lines: { some: {} } }, data: { status: 'ordered', orderedAt: new Date() } });
  } else if (status === 'cancelled') {
    await db.purchaseOrder.updateMany({ where: { id: poId, status: { in: ['draft', 'ordered'] } }, data: { status: 'cancelled' } });
  } else {
    const po = await db.purchaseOrder.findUnique({ where: { id: poId }, include: { lines: true } });
    if (po?.status === 'partial') {
      const missing = po.lines.reduce((n, l) => n + Math.max(0, l.quantity - l.received), 0);
      const note = [po.note, `Closed short on ${formatDate(new Date())}: ${missing} ${missing === 1 ? 'unit' : 'units'} never arrived.`].filter(Boolean).join(' ');
      await db.purchaseOrder.updateMany({ where: { id: poId, status: 'partial' }, data: { status: 'received', receivedAt: new Date(), note } });
    }
  }
  refresh();
}

class ReceiptConflict extends Error {}

export async function receivePurchaseOrder(poId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!id.safeParse(poId).success) return { message: 'Purchase order not found.' };
  const po = await db.purchaseOrder.findUnique({ where: { id: poId }, include: { lines: true } });
  if (!po || !['ordered', 'partial'].includes(po.status)) return { message: 'This purchase order can’t be received.' };
  const receipts = po.lines
    .map((l) => ({ line: l, qty: Math.max(0, Math.min(Math.floor(Number(formData.get(`recv-${l.id}`)) || 0), l.quantity - l.received)) }))
    .filter((r) => r.qty > 0);
  if (!receipts.length) return { message: 'Enter the quantities that arrived.' };
  const restocked: string[] = [];
  let notified = 0;
  try {
    await db.$transaction(async (tx) => {
      for (const r of receipts) {
        // Only if nobody booked this line since the page was read: a double click or a colleague
        // receiving the same delivery must not put the goods into stock twice.
        const claimed = await tx.purchaseOrderLine.updateMany({ where: { id: r.line.id, received: r.line.received }, data: { received: { increment: r.qty } } });
        if (claimed.count !== 1) throw new ReceiptConflict();
        const m = await moveStock(tx, { variantId: r.line.variantId, change: r.qty, reason: 'receive', reference: po.number, author: admin.name });
        if (m && m.before <= 0) restocked.push(r.line.variantId);
        notified += m?.notified ?? 0;
      }
      const lines = await tx.purchaseOrderLine.findMany({ where: { poId } });
      const complete = lines.every((l) => l.received >= l.quantity);
      await tx.purchaseOrder.update({ where: { id: poId }, data: { status: complete ? 'received' : 'partial', receivedAt: complete ? new Date() : null } });
    });
  } catch (e) {
    if (e instanceof ReceiptConflict) {
      refresh();
      return { message: 'Someone booked goods on this order a moment ago. Check the received quantities and try again.' };
    }
    throw e;
  }
  if (restocked.length) await touchProducts(restocked);
  refresh();
  const units = receipts.reduce((n, r) => n + r.qty, 0);
  return { ok: true, message: `${units} units booked into stock.${notified ? ` ${notified} waiting customers notified.` : ''}` };
}
