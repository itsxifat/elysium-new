import 'server-only';
import type { Prisma } from '@prisma/client';
import { db } from './db';
import { moveStock } from './inventory';
import { computeTotals, methodAvailable, type DiscountRule, type ShippingMethod } from './pricing';
import { formatMoney } from './money';
import { pricingFrom } from './settings';
import { formatBdMobile, zoneFor } from './bd';
import type { PaymentType } from './validation';

export class CheckoutError extends Error {}

/** httpOnly cookie listing the visitor's recent order ids, so guests can reopen their confirmation. */
export const RECENT_ORDERS_COOKIE = 'el_orders';

export type NewOrderInput = {
  ownerKey: string;
  userId: string | null;
  email: string;
  address: { name: string; line1: string; line2: string; city: string; region: string; postcode: string; country: string; phone: string };
  shippingMethod: ShippingMethod;
  giftMessage: string;
  paymentType: PaymentType;
  /** Receipt label, e.g. "bKash 01712-•••678" or "Visa ending 4242". */
  paymentMethod: string;
  emailOptIn: boolean;
  smsOptIn: boolean;
  source: string;
  device: string;
};

/**
 * Turns the bag into an order in a single transaction: re-prices everything server-side,
 * reserves stock with conditional updates (no overselling under concurrency), consumes the
 * discount, allocates the order number and empties the bag.
 */
export async function createOrderFromBag(input: NewOrderInput) {
  return db.$transaction(
    async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { ownerKey: input.ownerKey },
        include: {
          items: {
            where: { saved: false },
            orderBy: { createdAt: 'asc' },
            include: { variant: { include: { product: true } } },
          },
        },
      });
      if (!cart || cart.items.length === 0) throw new CheckoutError('Your bag is empty.');

      const zone = zoneFor(input.address.region);
      if (!methodAvailable(zone, input.shippingMethod)) {
        throw new CheckoutError('Express delivery is only available inside Dhaka. Choose standard delivery.');
      }

      const settings = await tx.storeSettings.update({
        where: { id: 1 },
        data: { nextOrderNumber: { increment: 1 } },
      });
      const number = `EL-${settings.nextOrderNumber - 1}`;

      for (const item of cart.items) {
        const { variant } = item;
        if (variant.product.status !== 'active') {
          throw new CheckoutError(`${variant.product.name} is no longer available. Remove it from your bag to continue.`);
        }
        const reserved = await moveStock(tx, { variantId: variant.id, change: -item.quantity, reason: 'sale', reference: number });
        if (!reserved) {
          const left = (await tx.variant.findUnique({ where: { id: variant.id }, select: { stock: true } }))?.stock ?? 0;
          throw new CheckoutError(
            left > 0
              ? `Only ${left} left of the ${variant.product.name} in ${variant.colour}, ${variant.size}. Update your bag and try again.`
              : `The ${variant.product.name} in ${variant.colour}, ${variant.size} has just sold out. Remove it to continue.`,
          );
        }
      }

      const lines = cart.items.map((i) => ({ price: i.variant.product.price, quantity: i.quantity }));
      const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);

      let rule: DiscountRule | null = null;
      if (cart.discountCode) {
        const now = new Date();
        const d = await tx.discount.findUnique({ where: { code: cart.discountCode } });
        const valid =
          d && d.active && (!d.startsAt || d.startsAt <= now) && (!d.endsAt || d.endsAt >= now) && subtotal >= d.minSubtotal;
        if (d && valid) {
          const used = await tx.discount.updateMany({
            where: { id: d.id, ...(d.usageLimit != null ? { usedCount: { lt: d.usageLimit } } : {}) },
            data: { usedCount: { increment: 1 } },
          });
          if (used.count === 1) rule = { code: d.code, type: d.type as DiscountRule['type'], value: d.value, minSubtotal: d.minSubtotal };
        }
      }

      const totals = computeTotals(lines, pricingFrom(settings), input.shippingMethod, rule, zone);
      if (input.paymentType === 'cod' && totals.total > settings.codMaxTotal) {
        throw new CheckoutError(`Cash on delivery is available for orders up to ${formatMoney(settings.codMaxTotal)}. Pay by bKash, Nagad or card instead.`);
      }
      const first = input.address.name.split(' ')[0] || 'you';
      const placedAt = Date.now();
      const cod = input.paymentType === 'cod';

      // The CRM contact: one per email, shared by guest and account orders.
      const existing = await tx.contact.findUnique({ where: { email: input.email } });
      const contact = existing
        ? await tx.contact.update({
            where: { id: existing.id },
            data: {
              name: input.address.name,
              phone: input.address.phone,
              district: input.address.region,
              ...(input.userId && !existing.userId ? { userId: input.userId } : {}),
              ...(input.emailOptIn ? { emailOptIn: true } : {}),
              ...(input.smsOptIn ? { smsOptIn: true } : {}),
            },
          })
        : await tx.contact.create({
            data: {
              email: input.email,
              name: input.address.name,
              phone: input.address.phone,
              district: input.address.region,
              userId: input.userId,
              emailOptIn: input.emailOptIn,
              smsOptIn: input.smsOptIn,
              source: input.source,
            },
          });

      const order = await tx.order.create({
        data: {
          number,
          userId: input.userId,
          contactId: contact.id,
          email: input.email,
          status: 'unfulfilled',
          paymentType: input.paymentType,
          paymentStatus: cod ? 'pending' : 'paid',
          paidAt: cod ? null : new Date(placedAt),
          subtotal: totals.subtotal,
          discountTotal: totals.discount,
          shippingTotal: totals.shipping,
          vatTotal: totals.vat,
          total: totals.total,
          discountCode: rule?.code ?? null,
          shippingMethod: input.shippingMethod,
          deliveryZone: zone,
          source: input.source,
          device: input.device,
          giftMessage: input.giftMessage,
          paymentMethod: input.paymentMethod,
          shipName: input.address.name,
          shipLine1: input.address.line1,
          shipLine2: input.address.line2,
          shipCity: input.address.city,
          shipRegion: input.address.region,
          shipPostcode: input.address.postcode,
          shipCountry: input.address.country,
          shipPhone: input.address.phone,
          items: {
            create: cart.items.map((i) => ({
              productId: i.variant.productId,
              variantId: i.variant.id,
              productSlug: i.variant.product.slug,
              name: i.variant.product.name,
              colour: i.variant.colour,
              colourHex: i.variant.colourHex,
              size: i.variant.size,
              sku: i.variant.sku,
              category: i.variant.product.category,
              price: i.variant.product.price,
              quantity: i.quantity,
            })),
          },
          events: {
            // Stamped a millisecond apart so the timeline always reads in the order they happened.
            create: [
              { kind: 'placed', message: 'Order placed on the online store', createdAt: new Date(placedAt) },
              cod
                ? { kind: 'payment', message: `Cash on delivery · ${formatMoney(totals.total)} to collect`, createdAt: new Date(placedAt + 1) }
                : { kind: 'payment', message: `Payment of ${formatMoney(totals.total)} received · ${input.paymentMethod}`, createdAt: new Date(placedAt + 1) },
              { kind: 'email', message: `Order confirmation emailed to ${first}`, createdAt: new Date(placedAt + 2) },
              { kind: 'sms', message: `Order confirmation sent by SMS to ${formatBdMobile(input.address.phone)}`, createdAt: new Date(placedAt + 3) },
            ],
          },
        },
        include: { items: true },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id, saved: false } });
      await tx.cart.update({ where: { id: cart.id }, data: { discountCode: null } });
      return order;
    },
    { isolationLevel: 'ReadCommitted' as Prisma.TransactionIsolationLevel, timeout: 15_000 },
  );
}

/** Puts stock back for every unreturned unit of an order (used when cancelling). */
export async function restockOrder(tx: Prisma.TransactionClient, orderId: string, author = 'System') {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { number: true, items: true } });
  for (const item of order.items) {
    const qty = item.quantity - item.returnedQty;
    if (item.variantId && qty > 0) {
      await moveStock(tx, { variantId: item.variantId, change: qty, reason: 'cancel', reference: order.number, author });
    }
  }
}
