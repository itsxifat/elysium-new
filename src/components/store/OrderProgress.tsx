import { cn, formatShortDate, formatWhen } from '@/lib/utils';
import { progressStep } from '@/lib/order-status';

type Props = {
  status: string;
  createdAt: Date;
  fulfilledAt: Date | null;
  deliveredAt: Date | null;
  eta: string;
  trackingNumber?: string;
};

/** Four-step order progress: square markers, ink for done, outlined for the current step. */
export function OrderProgress({ status, createdAt, fulfilledAt, deliveredAt, eta, trackingNumber }: Props) {
  if (status === 'cancelled') {
    return <p className="notice">This order was cancelled. Any payment taken has been refunded to the original card.</p>;
  }
  const step = progressStep(status);
  const steps = [
    { label: 'Confirmed', note: formatWhen(createdAt) },
    { label: 'Being prepared', note: step > 1 ? 'Packed in our studio' : 'In our studio now' },
    { label: 'Dispatched', note: fulfilledAt ? `${formatShortDate(fulfilledAt)}${trackingNumber ? ` · ${trackingNumber}` : ''}` : 'Tracking link by email' },
    { label: 'Delivered', note: deliveredAt ? formatShortDate(deliveredAt) : `Expected ${eta}` },
  ];
  return (
    <ol className="grid grid-cols-2 gap-y-8 sm:grid-cols-4">
      {steps.map((s, i) => {
        const done = i < step || (i === 3 && step === 3);
        const current = i === step && step < 3;
        return (
          <li key={s.label} aria-current={current ? 'step' : undefined} className="flex flex-col gap-3.5">
            <div className="flex items-center">
              {done ? (
                <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full bg-ink" />
              ) : current ? (
                <span aria-hidden="true" className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border border-ink bg-paper">
                  <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                </span>
              ) : (
                <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border border-field bg-paper" />
              )}
              {i < 3 ? <span aria-hidden="true" className={cn('h-px flex-1', i < step ? 'bg-ink' : 'bg-line')} /> : null}
            </div>
            <div className="flex flex-col gap-1 pr-3">
              <span className={cn('text-[13px] font-medium', !done && !current && 'text-graphite')}>
                {s.label}
                <span className="sr-only">{done ? ' (complete)' : current ? ' (current)' : ''}</span>
              </span>
              <span className="text-[12px] text-graphite" suppressHydrationWarning>
                {s.note}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
