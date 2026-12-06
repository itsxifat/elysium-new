import Link from 'next/link';
import { cn } from '@/lib/utils';
import { TabsRail } from './TabsRail';

export function PageHeader({ title, note, actions }: { title: string; note?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] leading-[1.1] tracking-[-0.02em]">{title}</h1>
        {note ? <span className="text-[13px] text-graphite">{note}</span> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ title, note, action, children, className, pad = true }: { title?: string; note?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn('card min-w-0', className)} aria-label={title}>
      {title ? (
        <div className="card-head">
          <div className="flex flex-col gap-1">
            <h2 className="card-title">{title}</h2>
            {note ? <span className="text-[12px] text-graphite">{note}</span> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={pad ? 'card-pad' : undefined}>{children}</div>
    </section>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; count?: number; current: boolean }[] }) {
  return (
    <TabsRail label="Filter" className="flex flex-wrap gap-x-6 border-b border-hairline px-6 max-md:gap-x-5 max-md:px-[18px]">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.current ? 'page' : undefined}
          className={cn(
            '-mb-px flex min-h-12 shrink-0 items-center gap-2 border-b-2 text-[13px] font-medium whitespace-nowrap',
            t.current ? 'border-ink text-ink' : 'border-transparent text-graphite hover:text-ink',
          )}
        >
          {t.label}
          {t.count != null ? <span className="tabular text-[12px] font-normal text-graphite">{t.count}</span> : null}
        </Link>
      ))}
    </TabsRail>
  );
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 border-t border-hairline px-6 py-3 text-[12px] text-graphite max-md:px-[18px]">
      <span className="tabular">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className="btn btn-quiet btn-sm">
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className="btn btn-quiet btn-sm">
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function Kpi({ label, value, delta, good, hint }: { label: string; value: string; delta?: string; good?: boolean | null; hint?: string }) {
  return (
    // Phones: two to a row, so the four headline numbers fit on one screen.
    <div className="card flex min-w-0 flex-col gap-2.5 px-6 py-[22px] max-md:gap-2 max-md:px-4 max-md:py-4">
      <span className="text-[12px] text-graphite">{label}</span>
      <span className="tabular truncate text-[30px] leading-none font-medium tracking-[-0.03em] max-md:text-[22px]">{value}</span>
      {delta ? (
        <span className="inline-flex flex-wrap items-center gap-x-1.5 text-[12px] max-md:text-[11px]">
          <span className={cn('font-medium', good == null ? 'text-neutral' : good ? 'text-positive' : 'text-critical')}>{delta}</span>
          <span className="text-graphite">
            vs previous<span className="max-md:hidden"> period</span>
          </span>
        </span>
      ) : hint ? (
        <span className="text-[12px] text-graphite max-md:text-[11px] max-md:leading-snug">{hint}</span>
      ) : null}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-12 text-center text-[13px] text-graphite">{children}</p>;
}

/** A thin share bar. Only the row that leads is drawn in ink; the rest sit a step back in grey. */
export function Bar({ pct, lead }: { pct: number; lead?: boolean }) {
  return (
    <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-mist">
      <span className={cn('block h-full rounded-full', lead ? 'bg-ink' : 'bg-field')} style={{ width: `${Math.min(100, Math.max(0.5, pct))}%` }} />
    </span>
  );
}

/**
 * Ranked horizontal bars: a label, the value as text (so nothing depends on reading bar length),
 * and a bar on a mist track, anchored to the left. The largest row leads in ink.
 */
export function BarList({ rows, empty = 'No data in this period yet.' }: { rows: { label: React.ReactNode; key: string; value: number; display: string; detail?: string }[]; empty?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length || max <= 0) return <p className="text-[13px] text-graphite">{empty}</p>;
  const lead = rows.findIndex((r) => r.value === max);
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r, i) => (
        <li key={r.key} className="flex flex-col gap-2">
          <div className="flex justify-between gap-4 text-[12px]">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="tabular shrink-0">
              <span className="font-medium">{r.display}</span>
              {r.detail ? <span className="text-graphite"> · {r.detail}</span> : null}
            </span>
          </div>
          <Bar pct={(r.value / max) * 100} lead={i === lead} />
        </li>
      ))}
    </ul>
  );
}

/** Time-period switcher shared by the dashboard and analytics. */
export function PeriodSwitch({ periods, current, href }: { periods: readonly { id: string; label: string }[]; current: string; href: (id: string) => string }) {
  return (
    <div role="group" aria-label="Time period" className="flex gap-0.5 rounded-full bg-paper p-1 shadow-[var(--shadow-card)]">
      {periods.map((x) => (
        <Link
          key={x.id}
          href={href(x.id)}
          aria-current={x.id === current ? 'true' : undefined}
          className={cn('flex h-[32px] items-center rounded-full px-3.5 text-[12px] font-medium', x.id === current ? 'bg-ink text-paper' : 'hover:bg-bone')}
        >
          {x.label}
        </Link>
      ))}
    </div>
  );
}
