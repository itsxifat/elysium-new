import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isCourier } from '@/lib/courier-meta';
import { pick, str, num } from '@/lib/couriers/core';
import { applyStatus } from '@/lib/couriers/shipments';
import { db } from '@/lib/db';

// Parcel status webhooks from the couriers. The secret key in the URL proves the call comes from a
// courier we gave it to (none of the three signs its requests); each courier's own handshake is
// answered too: CarryBee and Pathao expect 202 with an integration header, Steadfast a 200.

const PATHAO_HANDSHAKE = 'f3992ecc-59da-4cbe-a049-a13da2018d51';

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function reply(provider: string, request: Request, body: Record<string, unknown> = { status: 'success' }) {
  if (provider === 'carrybee') {
    const echo = request.headers.get('x-cb-webhook-integration-header') ?? '';
    return NextResponse.json(body, { status: 202, headers: echo ? { 'X-CB-Webhook-Integration-Header': echo } : {} });
  }
  if (provider === 'pathao') return NextResponse.json(body, { status: 202, headers: { 'X-Pathao-Merchant-Webhook-Integration-Secret': PATHAO_HANDSHAKE } });
  return NextResponse.json(body, { status: 200 });
}

export async function POST(request: Request, ctx: RouteContext<'/api/couriers/[provider]/webhook/[key]'>) {
  const { provider, key } = await ctx.params;
  if (!isCourier(provider) || !/^[A-Za-z0-9_-]{20,64}$/.test(key)) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const account = await db.courierAccount.findUnique({ where: { provider }, select: { webhookKey: true } });
  if (!account || !same(account.webhookKey, key)) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const text = await request.text();
  if (text.length > 64_000) return NextResponse.json({ error: 'too large' }, { status: 413 });
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    return NextResponse.json({ error: 'expected JSON' }, { status: 400 });
  }

  const consignment = str(pick(data, 'consignment_id', 'data.consignment_id', 'consignment.consignment_id'));
  const invoice = str(pick(data, 'invoice', 'merchant_order_id', 'data.merchant_order_id'));
  const raw = str(pick(data, 'status', 'order_status', 'delivery_status', 'event', 'data.order_status'));
  // A handshake or test ping carries no parcel: just answer it.
  if (!consignment && !invoice) return reply(provider, request);

  const shipment = await db.shipment.findFirst({
    where: { courier: provider, OR: [...(consignment ? [{ consignmentId: consignment }] : []), ...(invoice ? [{ invoice }] : [])] },
    orderBy: { createdAt: 'desc' },
  });
  if (!shipment) return reply(provider, request, { status: 'ignored', message: 'unknown consignment' });
  if (raw) {
    const collected = num(pick(data, 'collected_amount', 'cod_amount', 'data.collected_amount'));
    const fee = num(pick(data, 'delivery_fee', 'data.delivery_fee'));
    try {
      await applyStatus(shipment, raw, { collected: provider === 'steadfast' ? null : collected, fee }, 'webhook');
    } catch (e) {
      console.error('[courier] webhook apply failed', provider, consignment, e);
      return NextResponse.json({ error: 'try again' }, { status: 500 });
    }
  }
  return reply(provider, request);
}

/** Some panels open the URL to check it exists before saving. */
export async function GET(_request: Request, ctx: RouteContext<'/api/couriers/[provider]/webhook/[key]'>) {
  const { provider, key } = await ctx.params;
  if (!isCourier(provider)) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const account = await db.courierAccount.findUnique({ where: { provider }, select: { webhookKey: true } });
  if (!account || !/^[A-Za-z0-9_-]{20,64}$/.test(key) || !same(account.webhookKey, key)) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ status: 'ok' });
}
