import 'server-only';
import { Prisma } from '@prisma/client';

// Every stock change goes through these helpers, so the movement ledger always explains
// the current balance: what changed, why, by whom, and the balance afterwards.

export const MOVEMENT_REASONS = ['initial', 'sale', 'cancel', 'return', 'receive', 'adjustment', 'damage', 'count'] as const;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

export const MOVEMENT_LABELS: Record<MovementReason, string> = {
  initial: 'Opening stock',
  sale: 'Sold',
  cancel: 'Order cancelled',
  return: 'Customer return',
  receive: 'Received',
  adjustment: 'Adjustment',
  damage: 'Damaged or lost',
  count: 'Stock count',
};

/** Reasons staff can pick when adjusting stock by hand. */
export const MANUAL_REASONS: MovementReason[] = ['receive', 'count', 'damage', 'adjustment'];

type Move = {
  variantId: string;
  reason: MovementReason;
  reference?: string;
  note?: string;
  author?: string;
  at?: Date;
};

export type MoveResult = { before: number; after: number; notified: number };

async function record(tx: Prisma.TransactionClient, m: Move, before: number, after: number): Promise<MoveResult> {
  if (after !== before) {
    await tx.stockMovement.create({
      data: {
        variantId: m.variantId,
        change: after - before,
        balanceAfter: after,
        reason: m.reason,
        reference: m.reference ?? '',
        note: m.note ?? '',
        author: m.author ?? 'System',
        ...(m.at ? { createdAt: m.at } : {}),
      },
    });
  }
  let notified = 0;
  if (before <= 0 && after > 0) {
    // Back in stock: everyone waiting on this size is notified (the email itself is sent by the mailer).
    notified = (await tx.stockAlert.updateMany({ where: { variantId: m.variantId, notifiedAt: null }, data: { notifiedAt: new Date() } })).count;
  }
  return { before, after, notified };
}

/**
 * Adds `change` (negative to take stock out). Refuses to go below zero: returns null when there
 * isn't enough stock, which makes it safe for checkout under concurrency.
 */
export async function moveStock(tx: Prisma.TransactionClient, m: Move & { change: number }): Promise<MoveResult | null> {
  const rows = await tx.$queryRaw<{ stock: number }[]>(Prisma.sql`
    UPDATE "Variant" SET "stock" = "stock" + ${m.change}
    WHERE "id" = ${m.variantId} AND "stock" + ${m.change} >= 0
    RETURNING "stock"`);
  if (rows.length === 0) return null;
  const after = Number(rows[0]!.stock);
  return record(tx, m, after - m.change, after);
}

/** Sets an absolute balance (a stock count, or an edit in the product editor). */
export async function setStockLevel(tx: Prisma.TransactionClient, m: Move & { stock: number }): Promise<MoveResult | null> {
  const rows = await tx.$queryRaw<{ before: number; after: number }[]>(Prisma.sql`
    UPDATE "Variant" v SET "stock" = ${m.stock}
    FROM (SELECT "id", "stock" FROM "Variant" WHERE "id" = ${m.variantId} FOR UPDATE) old
    WHERE v."id" = old."id"
    RETURNING old."stock" AS "before", v."stock" AS "after"`);
  if (rows.length === 0) return null;
  return record(tx, m, Number(rows[0]!.before), Number(rows[0]!.after));
}
