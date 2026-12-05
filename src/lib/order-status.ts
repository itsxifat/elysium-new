// Labels and chip tones for order, payment, return and review states. Safe on client and server.

export type ChipTone = 'positive' | 'attention' | 'critical' | 'neutral' | 'outline' | 'ink';

export const ORDER_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  unfulfilled: { label: 'Unfulfilled', tone: 'attention' },
  fulfilled: { label: 'Fulfilled', tone: 'neutral' },
  delivered: { label: 'Delivered', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'outline' },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  pending: { label: 'Cash to collect', tone: 'attention' },
  paid: { label: 'Paid', tone: 'positive' },
  voided: { label: 'Not collected', tone: 'outline' },
  failed: { label: 'Payment failed', tone: 'critical' },
  partially_refunded: { label: 'Partially refunded', tone: 'neutral' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

export const RETURN_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  requested: { label: 'Return requested', tone: 'attention' },
  received: { label: 'Return received', tone: 'neutral' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  rejected: { label: 'Return declined', tone: 'outline' },
};

export const REVIEW_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  pending: { label: 'Awaiting moderation', tone: 'attention' },
  published: { label: 'Published', tone: 'positive' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

export const PRODUCT_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  active: { label: 'Active', tone: 'positive' },
  draft: { label: 'Draft', tone: 'outline' },
  archived: { label: 'Archived', tone: 'neutral' },
};

/** Customer-facing progress: 0 Confirmed, 1 Being prepared, 2 Dispatched, 3 Delivered. */
export function progressStep(status: string): number {
  if (status === 'delivered') return 3;
  if (status === 'fulfilled') return 2;
  return 1;
}

export function customerStatus(status: string): string {
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'delivered') return 'Delivered';
  if (status === 'fulfilled') return 'On its way';
  return 'Being prepared';
}

export const RETURN_REASONS = [
  'Too small',
  'Too large',
  'Not as pictured',
  'Changed my mind',
  'Arrived damaged or faulty',
  'Received the wrong item',
] as const;

/** Purchase orders to suppliers. */
export const PO_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  draft: { label: 'Draft', tone: 'outline' },
  ordered: { label: 'Ordered', tone: 'attention' },
  partial: { label: 'Partly received', tone: 'attention' },
  received: { label: 'Received', tone: 'positive' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
