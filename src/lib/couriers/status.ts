// Folds each courier's own status wording (from polling or webhooks) into our shipment states:
// booked → in_transit / hold → delivered | partial | returning → returned, or cancelled before pickup.

export type ShipmentState = 'booked' | 'in_transit' | 'hold' | 'delivered' | 'partial' | 'returning' | 'returned' | 'cancelled';

function slug(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^order\./, '')
    .replace(/[\s.-]+/g, '_');
}

const STEADFAST: Record<string, ShipmentState> = {
  in_review: 'booked',
  pending: 'in_transit',
  hold: 'hold',
  delivered_approval_pending: 'in_transit',
  partial_delivered_approval_pending: 'in_transit',
  cancelled_approval_pending: 'returning',
  unknown_approval_pending: 'hold',
  delivered: 'delivered',
  partial_delivered: 'partial',
  cancelled: 'returned',
  exceptional: 'hold',
  unknown: 'hold',
};

const GENERIC: [RegExp, ShipmentState][] = [
  [/^(paid_return|returned|returned_to_merchant|return_paid|return_delivered)$/, 'returned'],
  [/return/, 'returning'],
  [/^partial/, 'partial'],
  [/^(delivered|paid|payment_invoice|invoice_paid)$/, 'delivered'],
  [/^(pickup_cancel(l)?ed|cancel(l)?ed)$/, 'cancelled'],
  [/^pickup_failed$/, 'booked'],
  [/(hold|fail|exceptional|unknown)/, 'hold'],
  [/^(pending|created|order_created|new|pickup_requested|assigned_for_pickup|assigned|in_review)$/, 'booked'],
  [/(picked|transit|hub|sorting|warehouse|out_for_delivery|assigned_for_delivery|exchange|received)/, 'in_transit'],
];

/** Our state for a courier status, or null when the wording is new to us (the raw text is still kept). */
export function normalizeStatus(courier: string, raw: string): ShipmentState | null {
  const s = slug(raw);
  // "updated" only says the order's details changed, not where the parcel is.
  if (!s || s === 'updated') return null;
  if (courier === 'steadfast' && STEADFAST[s]) return STEADFAST[s];
  for (const [re, state] of GENERIC) if (re.test(s)) return state;
  return null;
}

/** "partial_delivered_approval_pending" → "Partial delivered approval pending". */
export function prettyStatus(raw: string): string {
  const s = raw.replace(/^order\./i, '').replace(/[_.-]+/g, ' ').trim();
  return s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : '';
}

/** States in which the parcel has left the store. */
export const PICKED_UP: ShipmentState[] = ['in_transit', 'hold', 'delivered', 'partial', 'returning', 'returned'];

const RANK: Record<ShipmentState, number> = { booked: 0, in_transit: 1, hold: 1, returning: 2, delivered: 3, partial: 3, returned: 3, cancelled: 3 };

/** Whether moving from one state to the next is progress. Late or repeated news never moves a parcel back. */
export function moves(from: ShipmentState, to: ShipmentState): boolean {
  if (from === to) return false;
  if (RANK[from] === 3) return false;
  return RANK[to] >= RANK[from];
}
