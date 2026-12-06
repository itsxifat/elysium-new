import type { Ctx } from './core';

export type BookInput = {
  /** Merchant order id sent to the courier; unique per booking (EL-100123, then EL-100123-2…). */
  invoice: string;
  name: string;
  /** 01XXXXXXXXX */
  phone: string;
  /** The whole address on one line, as printed on the parcel. */
  address: string;
  /** Area or thana. */
  area: string;
  district: string;
  /** Cash to collect, in whole taka. 0 for prepaid orders. */
  cod: number;
  note: string;
  description: string;
  quantity: number;
  grams: number;
  express: boolean;
};

export type BookResult = { consignmentId: string; trackingCode: string; status: string; fee: number | null };
export type StatusResult = { raw: string; collected?: number | null; fee?: number | null };
export type FraudResult = { total: number; delivered: number; cancelled: number; detail?: Record<string, unknown> };
export type StoreOption = { id: string; name: string; isDefault?: boolean };
export type ConsignmentRef = { consignmentId: string; trackingCode: string; invoice: string };

export interface CourierClient {
  /** Checks the keys work. Returns a short message and, where the courier has them, its pickup stores. */
  test(ctx: Ctx): Promise<{ message: string; stores?: StoreOption[] }>;
  book(ctx: Ctx, input: BookInput): Promise<BookResult>;
  status(ctx: Ctx, ref: ConsignmentRef): Promise<StatusResult>;
  cancel?(ctx: Ctx, ref: ConsignmentRef, reason: string): Promise<void>;
  /** Delivery record for a mobile number (01XXXXXXXXX) across every merchant on this courier. */
  fraud(ctx: Ctx, phone: string): Promise<FraudResult>;
  /** Whether a fraud check is possible with the keys saved. */
  canCheckFraud(ctx: Ctx): boolean;
}
