// Pure pricing rules, shared by the server (source of truth) and the checkout UI (live preview).
//
// Bangladesh retail rules: shelf prices are VAT-inclusive (MRP), so VAT is never added at checkout;
// the receipt shows how much of the price is VAT. Delivery is charged by zone (inside or outside
// Dhaka), with express delivery inside Dhaka only.

import type { DeliveryZone } from './bd';

export type ShippingMethod = 'standard' | 'express';

export const SHIPPING_METHODS: { id: ShippingMethod; label: string }[] = [
  { id: 'standard', label: 'Standard delivery' },
  { id: 'express', label: 'Express delivery' },
];

/** Working-day delivery promise per zone and method. One rule for the product page, checkout and orders. */
export const DELIVERY_DAYS: Record<DeliveryZone, Partial<Record<ShippingMethod, [number, number]>>> = {
  dhaka: { standard: [1, 2], express: [1, 1] },
  outside: { standard: [3, 5] },
};

export function deliveryNote(zone: DeliveryZone, method: ShippingMethod): string {
  const days = DELIVERY_DAYS[zone][method];
  if (!days) return 'Not available for this address';
  if (method === 'express') return 'Next working day · order by 2 pm';
  return `${days[0]}–${days[1]} working days`;
}

export function methodAvailable(zone: DeliveryZone, method: ShippingMethod): boolean {
  return !!DELIVERY_DAYS[zone][method];
}

export type PricingSettings = {
  freeShippingThreshold: number;
  dhakaRate: number;
  outsideDhakaRate: number;
  expressRate: number;
  vatRateBps: number; // 1000 = 10%, already included in prices
};

export type DiscountRule = {
  code: string;
  type: 'percent' | 'fixed' | 'shipping';
  value: number;
  minSubtotal: number;
};

export type Totals = {
  subtotal: number;
  discount: number;
  shipping: number;
  /** The VAT contained in the (VAT-inclusive) merchandise total. Informational: never added on top. */
  vat: number;
  total: number;
  itemCount: number;
  /** How much more to spend for free standard delivery (0 when reached). */
  freeShippingRemaining: number;
  discountApplied: boolean;
};

export function isShippingMethod(v: unknown): v is ShippingMethod {
  return v === 'standard' || v === 'express';
}

export function shippingRate(method: ShippingMethod, zone: DeliveryZone, s: PricingSettings, merchandise: number): number {
  if (method === 'express') return s.expressRate;
  if (merchandise >= s.freeShippingThreshold) return 0;
  return zone === 'dhaka' ? s.dhakaRate : s.outsideDhakaRate;
}

/** VAT contained in a VAT-inclusive amount. */
export function vatIncluded(amount: number, vatRateBps: number): number {
  return Math.round((amount * vatRateBps) / (10000 + vatRateBps));
}

export function computeTotals(
  lines: { price: number; quantity: number }[],
  settings: PricingSettings,
  method: ShippingMethod = 'standard',
  discount: DiscountRule | null = null,
  zone: DeliveryZone = 'dhaka',
): Totals {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const qualifies = !!discount && subtotal > 0 && subtotal >= discount.minSubtotal;

  let discountAmount = 0;
  if (qualifies && discount!.type === 'percent') discountAmount = Math.round((subtotal * discount!.value) / 100);
  if (qualifies && discount!.type === 'fixed') discountAmount = Math.min(discount!.value, subtotal);
  // Keep totals in whole taka, as Bangladeshi receipts are.
  discountAmount = Math.round(discountAmount / 100) * 100;

  const merchandise = subtotal - discountAmount;
  let shipping = subtotal === 0 ? 0 : shippingRate(method, zone, settings, merchandise);
  if (qualifies && discount!.type === 'shipping' && method === 'standard') shipping = 0;

  return {
    subtotal,
    discount: discountAmount,
    shipping,
    vat: vatIncluded(merchandise, settings.vatRateBps),
    total: merchandise + shipping,
    itemCount,
    freeShippingRemaining: Math.max(0, settings.freeShippingThreshold - merchandise),
    discountApplied: qualifies,
  };
}
