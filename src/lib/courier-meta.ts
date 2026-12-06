// Courier names, credential fields, shipment states and routing labels. Safe on client and server.

import type { ChipTone } from './order-status';

export const COURIERS = ['steadfast', 'pathao', 'carrybee'] as const;
export type Courier = (typeof COURIERS)[number];

export function isCourier(v: unknown): v is Courier {
  return typeof v === 'string' && (COURIERS as readonly string[]).includes(v);
}

export const COURIER_LABELS: Record<Courier, string> = {
  steadfast: 'Steadfast',
  pathao: 'Pathao',
  carrybee: 'CarryBee',
};

/** Each courier's swatch in split bars and charts: monochrome steps, always labelled in text too. */
export const COURIER_SWATCH: Record<Courier, string> = { steadfast: 'bg-ink', pathao: 'bg-field', carrybee: 'bg-line' };

export type CredentialField = { key: string; label: string; secret?: boolean; help?: string; type?: 'email' | 'tel' | 'text' };

/** What each courier's API needs. Secret fields are never sent back to the browser. */
export const API_FIELDS: Record<Courier, CredentialField[]> = {
  steadfast: [
    { key: 'apiKey', label: 'API key', secret: true },
    { key: 'secretKey', label: 'Secret key', secret: true },
  ],
  pathao: [
    { key: 'clientId', label: 'Client ID' },
    { key: 'clientSecret', label: 'Client secret', secret: true },
    { key: 'username', label: 'Merchant login email', type: 'email' },
    { key: 'password', label: 'Merchant login password', secret: true },
  ],
  carrybee: [
    { key: 'clientId', label: 'Client ID' },
    { key: 'clientSecret', label: 'Client secret', secret: true },
    { key: 'clientContext', label: 'Client context', secret: true },
  ],
};

/**
 * The merchant panel login used only for the fraud check, which the couriers offer in their panels
 * rather than in their APIs. Pathao's panel uses the same login as its API, so it needs nothing extra.
 */
export const PANEL_FIELDS: Record<Courier, CredentialField[]> = {
  steadfast: [
    { key: 'panelEmail', label: 'steadfast.com.bd login email', type: 'email' },
    { key: 'panelPassword', label: 'steadfast.com.bd password', secret: true },
  ],
  pathao: [],
  carrybee: [
    { key: 'panelPhone', label: 'merchant.carrybee.com login mobile', type: 'tel' },
    { key: 'panelPassword', label: 'merchant.carrybee.com password', secret: true },
  ],
};

/** Couriers whose API books into a chosen pickup store. */
export const NEEDS_STORE: Record<Courier, boolean> = { steadfast: false, pathao: true, carrybee: true };
export const HAS_SANDBOX: Record<Courier, boolean> = { steadfast: false, pathao: true, carrybee: true };
/** Couriers whose API can cancel a booking before pickup. */
export const CAN_CANCEL: Record<Courier, boolean> = { steadfast: false, pathao: false, carrybee: true };

export const SHIPMENT_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  booked: { label: 'Booked', tone: 'neutral' },
  in_transit: { label: 'In transit', tone: 'neutral' },
  hold: { label: 'On hold', tone: 'attention' },
  delivered: { label: 'Delivered', tone: 'positive' },
  partial: { label: 'Part delivered', tone: 'attention' },
  returning: { label: 'Returning', tone: 'critical' },
  returned: { label: 'Returned', tone: 'critical' },
  cancelled: { label: 'Booking cancelled', tone: 'outline' },
};

/** States after which the courier sends no more news. */
export const FINAL_SHIPMENT = ['delivered', 'partial', 'returned', 'cancelled'];

export type RouteZone = 'dhaka' | 'suburb' | 'outside';
export const ROUTE_ZONES: { id: RouteZone; label: string; note: string }[] = [
  { id: 'dhaka', label: 'Dhaka city', note: 'Dhaka district, outside the suburb list' },
  { id: 'suburb', label: 'Dhaka suburbs', note: 'Suburb districts and areas below' },
  { id: 'outside', label: 'Outside Dhaka', note: 'Every other district' },
];
export const ZONE_SHORT: Record<RouteZone, string> = { dhaka: 'Dhaka city', suburb: 'Dhaka suburbs', outside: 'Outside Dhaka' };

export type SplitShare = { courier: Courier; share: number };

/** Public tracking page for a consignment, where the courier has one. */
export function trackingUrl(courier: string, code: string, phone?: string): string | null {
  if (!code) return null;
  if (courier === 'steadfast') return `https://steadfast.com.bd/t/${encodeURIComponent(code)}`;
  if (courier === 'pathao') {
    const local = phone ? `0${phone.replace(/\D/g, '').slice(-10)}` : '';
    return `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(code)}${local.length === 11 ? `&phone=${local}` : ''}`;
  }
  return null;
}

export type FraudLevel = 'new' | 'good' | 'mixed' | 'risky';
export const FRAUD_LEVEL: Record<FraudLevel, { label: string; tone: ChipTone }> = {
  new: { label: 'No history', tone: 'outline' },
  good: { label: 'Reliable', tone: 'positive' },
  mixed: { label: 'Some returns', tone: 'attention' },
  risky: { label: 'High risk', tone: 'critical' },
};

/** Rates a delivery record: under half accepted, with at least two refusals, is high risk. */
export function fraudLevel(delivered: number, cancelled: number): FraudLevel {
  const total = delivered + cancelled;
  if (total === 0) return 'new';
  const ratio = delivered / total;
  if (ratio < 0.5 && cancelled >= 2) return 'risky';
  if (ratio < 0.8) return 'mixed';
  return 'good';
}
