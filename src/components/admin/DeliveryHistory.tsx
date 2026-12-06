'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { checkFraud } from '@/actions/admin-couriers';
import { RefreshIcon } from '@/components/icons';
import { Chip } from '@/components/ui';
import { COURIER_LABELS, FRAUD_LEVEL, fraudLevel, type Courier } from '@/lib/courier-meta';
import type { FraudReport } from '@/lib/couriers/fraud';
import { formatMoney } from '@/lib/money';
import { cn, formatWhen, plural } from '@/lib/utils';

/** Delivered against refused, as one bar: ink for accepted, red for refused. */
function RatioBar({ delivered, cancelled, thin }: { delivered: number; cancelled: number; thin?: boolean }) {
  const total = delivered + cancelled;
  return (
    <span aria-hidden="true" className={cn('flex gap-[2px] overflow-hidden rounded-full bg-mist', thin ? 'h-1' : 'h-2')}>
      {total ? (
        <>
          {delivered ? <span className="h-full rounded-full bg-ink" style={{ width: `${(delivered / total) * 100}%` }} /> : null}
          {cancelled ? <span className="h-full rounded-full bg-critical" style={{ width: `${(cancelled / total) * 100}%` }} /> : null}
        </>
      ) : null}
    </span>
  );
}

function pct(d: number, c: number) {
  return d + c ? `${Math.round((d / (d + c)) * 100)}%` : '—';
}

/**
 * A customer's delivery record by mobile number: our own orders, then every courier's record with
 * all merchants. Checks the couriers on open when the stored answers are missing or a day old.
 */
export function DeliveryHistory({ phone, orderId, initial, auto, compact }: { phone: string; orderId?: string; initial: FraudReport | null; auto: boolean; compact?: boolean }) {
  const [report, setReport] = useState(initial);
  const [pending, start] = useTransition();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current || !auto || !initial?.pending.length) return;
    ran.current = true;
    start(async () => setReport((await checkFraud(phone, false, orderId)) ?? initial));
  }, [auto, initial, phone, orderId]);

  if (!report) return <p className="text-[13px] text-graphite">Enter a Bangladeshi mobile number to check.</p>;
  const { ours, rows, combined } = report;
  const level = FRAUD_LEVEL[combined.level];
  const checked = rows.map((r) => r.checkedAt).filter(Boolean).sort((a, b) => +new Date(b!) - +new Date(a!))[0];
  const waiting = pending ? report.pending : [];
  const oursLevel = fraudLevel(ours.delivered, ours.returned);
  const accepted = combined.delivered + ours.delivered;
  const refused = combined.cancelled + ours.returned;
  const ourLine = [
    plural(ours.orders, compact && orderId ? 'other order' : 'order'),
    ours.delivered ? `${ours.delivered} delivered` : '',
    ours.returned ? `${ours.returned} refused at the door` : '',
    ours.cancelled ? `${ours.cancelled} cancelled before dispatch` : '',
    ours.open ? `${ours.open} open` : '',
    ours.spent ? `${formatMoney(ours.spent)} spent` : '',
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-5" aria-busy={pending}>
      {accepted + refused ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="tabular text-[30px] leading-none font-medium tracking-[-0.03em]">{pct(accepted, refused)}</span>
              <span className="text-[12px] text-graphite">
                {accepted} of {accepted + refused} parcels accepted
              </span>
            </div>
            <Chip tone={level.tone}>{level.label}</Chip>
          </div>
          <RatioBar delivered={accepted} cancelled={refused} />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] leading-relaxed text-graphite">{pending ? 'Looking this number up…' : 'No finished deliveries on record for this number yet.'}</span>
          <Chip tone={level.tone}>{level.label}</Chip>
        </div>
      )}

      <ul className="flex flex-col">
        <li className="flex flex-col gap-2 border-b border-hairline py-3 first:pt-0">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-medium">Our store</span>
            <span className="tabular text-[12px] text-graphite">{ours.orders ? pct(ours.delivered, ours.returned) : 'First order'}</span>
          </div>
          {ours.orders ? (
            <>
              <RatioBar delivered={ours.delivered} cancelled={ours.returned} thin />
              <span className="text-[12px] leading-relaxed text-graphite">{ourLine.join(' · ')}</span>
            </>
          ) : (
            <span className="text-[12px] text-graphite">{orderId ? 'No other orders from this number.' : 'No orders from this number yet.'}</span>
          )}
          {oursLevel === 'risky' ? <span className="text-[12px] text-critical">Refused most parcels we sent.</span> : null}
        </li>
        {rows.map((r) => (
          <li key={r.source} className="flex flex-col gap-2 border-b border-hairline py-3 last:border-b-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="font-medium">
                {r.label}
                {r.via ? <span className="ml-1.5 text-[11px] font-normal text-graphite">via {r.via}</span> : null}
              </span>
              <span className={cn('tabular text-[12px]', r.level === 'risky' ? 'font-medium text-critical' : 'text-graphite')}>{r.error ? '' : r.total ? pct(r.delivered, r.cancelled) : 'No parcels'}</span>
            </div>
            {r.error ? (
              <span className="text-[12px] leading-relaxed text-critical">{r.error}</span>
            ) : r.total ? (
              <>
                <RatioBar delivered={r.delivered} cancelled={r.cancelled} thin />
                <span className="tabular text-[12px] text-graphite">
                  {plural(r.total, 'parcel')} · {r.delivered} delivered · {r.cancelled} cancelled
                </span>
              </>
            ) : null}
          </li>
        ))}
        {waiting.map((s) => (
          <li key={s} className="flex items-center justify-between gap-3 border-b border-hairline py-3 text-[13px] last:border-b-0 last:pb-0">
            <span className="font-medium">{COURIER_LABELS[s as Courier] ?? 'BD Courier'}</span>
            <span className="skeleton h-3 w-20 rounded-full" aria-label="Checking" />
          </li>
        ))}
      </ul>

      {report.configured ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[12px] text-graphite" aria-live="polite">
            {pending ? 'Asking the couriers…' : checked ? `Couriers checked ${formatWhen(checked)}` : report.pending.length ? 'Couriers not checked yet' : ''}
          </span>
          <button type="button" disabled={pending} onClick={() => start(async () => setReport((await checkFraud(phone, true, orderId)) ?? report))} className="btn btn-quiet btn-sm">
            <RefreshIcon className={pending ? 'animate-spin' : undefined} />
            {checked || !report.pending.length ? 'Check again' : 'Check couriers'}
          </button>
        </div>
      ) : (
        <p className="text-[12px] leading-relaxed text-graphite">
          Only our own orders so far.{' '}
          <Link href="/admin/couriers" className="text-ink underline underline-offset-4">
            Connect a courier
          </Link>{' '}
          to see how this customer did with other shops.
        </p>
      )}
    </div>
  );
}
