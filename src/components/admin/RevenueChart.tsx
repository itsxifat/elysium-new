'use client';

import { useMemo, useRef, useState } from 'react';
import { formatMoney, formatMoneyCompact } from '@/lib/money';
import { cn } from '@/lib/utils';
import { SEQUENTIAL_RAMP } from '@/lib/viz';

export type TrendPoint = { label: string; value: number; previous?: number; detail?: string };
type Format = 'money' | 'count' | 'percent';

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/**
 * A smooth line through every point that never overshoots between two of them (monotone cubic),
 * returned as one path segment per gap so the last one can be drawn on its own.
 */
function monotoneSegments(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return { start: pts[0] ? `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}` : '', segs: [] as string[] };
  const f = (v: number) => v.toFixed(1);
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1]![0] - pts[i]![0];
    m[i] = dx[i] ? (pts[i + 1]![1] - pts[i]![1]) / dx[i]! : 0;
  }
  const t: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = m[i - 1]!;
    const b = m[i]!;
    t[i] = a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b);
  }
  t[n - 1] = m[n - 2]!;
  const segs: string[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3;
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    segs.push(`C${f(x0 + h)},${f(y0 + t[i]! * h)} ${f(x1 - h)},${f(y1 - t[i + 1]! * h)} ${f(x1)},${f(y1)}`);
  }
  return { start: `M${f(pts[0]![0])},${f(pts[0]![1])}`, segs };
}

const full = (f: Format, v: number) => (f === 'money' ? formatMoney(Math.round(v)) : f === 'percent' ? `${(v * 100).toFixed(1)}%` : Math.round(v).toLocaleString('en-IN'));
const short = (f: Format, v: number) =>
  f === 'money' ? formatMoneyCompact(v) : f === 'percent' ? `${Math.round(v * 100)}%` : v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(Math.round(v));

/**
 * One measure over time: a smooth ink line, optionally against the previous period as a dashed
 * grey line (identity by line style and legend, never colour alone). When the last point is still
 * filling up (today, this month), it is drawn as a dotted stitch, so a quiet morning never reads
 * as a crash. Crosshair + tooltip, and a table view for screen readers and exact values.
 */
export function TrendChart({
  title,
  note,
  points,
  format = 'money',
  className,
  height = 280,
  partialLast = false,
  partialLabel = 'So far',
}: {
  title: string;
  note?: string;
  points: TrendPoint[];
  format?: Format;
  className?: string;
  height?: number;
  /** The last point covers a period that has not ended yet. */
  partialLast?: boolean;
  /** Legend and tooltip wording for that point, like "Today so far". */
  partialLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const compare = points.some((p) => p.previous != null);
  const max = niceMax(Math.max(...points.map((p) => Math.max(p.value, p.previous ?? 0)), 0));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ y: 1 - t, label: short(format, max * t) }));
  const W = 1000;
  const H = height;
  const x = (i: number) => (points.length <= 1 ? W / 2 : (i / (points.length - 1)) * W);
  const y = (v: number) => H - (v / max) * H;
  const partial = partialLast && points.length > 1;
  const solidEnd = partial ? points.length - 2 : points.length - 1;
  const { path, stitch, area } = useMemo(() => {
    const { start, segs } = monotoneSegments(points.map((p, i) => [x(i), y(p.value)]));
    const solid = `${start} ${segs.slice(0, solidEnd).join(' ')}`;
    const last = points.length - 1;
    return {
      path: solid,
      stitch: partial ? `M${x(last - 1).toFixed(1)},${y(points[last - 1]!.value).toFixed(1)} ${segs[last - 1]}` : '',
      area: `${solid} L${x(solidEnd).toFixed(1)},${H} L${x(0)},${H} Z`,
    };
  }, [points, max, partial, solidEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevPath = useMemo(() => {
    if (!compare) return '';
    const { start, segs } = monotoneSegments(points.map((p, i) => [x(i), y(p.previous ?? 0)]));
    return `${start} ${segs.join(' ')}`;
  }, [points, max, compare]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = points.reduce((s, p) => s + p.value, 0);
  const prevTotal = points.reduce((s, p) => s + (p.previous ?? 0), 0);
  const best = points.reduce((b, p) => (p.value > b.value ? p : b), points[0] ?? { label: '', value: 0 });
  const xLabels = points.length > 1 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];
  const titleId = `trend-${title.replace(/\W+/g, '-').toLowerCase()}`;

  function onMove(e: React.MouseEvent) {
    const r = ref.current!.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  }

  const hp = hover != null ? points[hover] : null;
  const hx = hover != null ? (x(hover) / W) * 100 : 0;
  const hoverPartial = partial && hover === points.length - 1;

  return (
    <section aria-labelledby={titleId} className={cn('card flex min-w-0 flex-col gap-5 p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h2 id={titleId} className="text-[14px] font-medium tracking-normal">
            {title}
          </h2>
          {note ? <span className="text-[12px] text-graphite">{note}</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {compare || partial ? (
            <ul aria-label="Legend" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-body">
              <li className="flex items-center gap-2">
                <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-ink" />
                This period
              </li>
              {compare ? (
                <li className="flex items-center gap-2">
                  <span aria-hidden="true" className="w-4 border-t-[1.5px] border-dashed border-field" />
                  Previous period
                </li>
              ) : null}
              {partial ? (
                <li className="flex items-center gap-2">
                  <span aria-hidden="true" className="w-4 border-t-2 border-dotted border-ink" />
                  {partialLabel}
                </li>
              ) : null}
            </ul>
          ) : null}
          <button type="button" onClick={() => setTable((t) => !t)} aria-pressed={table} className="btn btn-quiet h-8 px-3 text-[12px]">
            {table ? 'Show chart' : 'Show table'}
          </button>
        </div>
      </div>

      {table ? (
        <div className="overflow-auto rounded-control bg-faint" style={{ maxHeight: height + 24 }}>
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-bone">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Period
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {title}
                </th>
                {compare ? (
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Previous period
                  </th>
                ) : null}
                {points.some((p) => p.detail) ? (
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Detail
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={`${p.label}-${i}`} className="border-t border-hairline">
                  <td className="px-3 py-2">
                    {p.label}
                    {partial && i === points.length - 1 ? <span className="text-graphite"> · so far</span> : null}
                  </td>
                  <td className="tabular px-3 py-2 text-right">{full(format, p.value)}</td>
                  {compare ? <td className="tabular px-3 py-2 text-right text-graphite">{full(format, p.previous ?? 0)}</td> : null}
                  {p.detail != null ? <td className="tabular px-3 py-2 text-right text-graphite">{p.detail}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-2">
          <div aria-hidden="true" className="tabular relative text-[11px] text-graphite" style={{ height }}>
            {ticks.map((t) => (
              <span key={t.y} className="absolute right-0 -translate-y-1/2" style={{ top: `${t.y * 100}%` }}>
                {t.label}
              </span>
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-2.5">
            <div
              ref={ref}
              role="img"
              aria-label={`${title} line chart. Total ${full(format, total)}${compare ? `, previous period ${full(format, prevTotal)}` : ''}. Highest: ${best.label}, ${full(format, best.value)}.${partial ? ` The last point, ${points[points.length - 1]!.label}, is not over yet.` : ''}`}
              className="relative cursor-crosshair"
              style={{ height }}
              onMouseMove={onMove}
              onMouseLeave={() => setHover(null)}
            >
              {ticks.map((t) => (
                <span key={t.y} aria-hidden="true" className={`absolute inset-x-0 h-px ${t.y === 1 ? 'bg-line' : 'bg-hairline'}`} style={{ top: `${t.y * 100}%` }} />
              ))}
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                <path d={area} fill="#111111" fillOpacity={0.045} />
                {compare ? (
                  <path d={prevPath} fill="none" stroke="#8F8C87" strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                ) : null}
                <path d={path} fill="none" stroke="#111111" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                {stitch ? (
                  <path d={stitch} fill="none" stroke="#111111" strokeWidth={2} strokeDasharray="0.1 5" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                ) : null}
              </svg>
              {hp ? (
                <>
                  <span aria-hidden="true" className="absolute inset-y-0 w-px bg-field" style={{ left: `${hx}%` }} />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute -mt-[5px] -ml-[5px] h-2.5 w-2.5 rounded-full shadow-[0_0_0_2px_#fff]',
                      hoverPartial ? 'border-2 border-ink bg-paper' : 'bg-ink',
                    )}
                    style={{ left: `${hx}%`, top: `${(y(hp.value) / H) * 100}%` }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 z-10 flex flex-col gap-[3px] rounded-[10px] bg-ink px-2.5 py-2 text-[11px] whitespace-nowrap text-paper"
                    style={{ left: `${hx}%`, transform: hx > 70 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
                  >
                    <span className="text-ash">
                      {hp.label}
                      {hoverPartial ? ` · ${partialLabel.toLowerCase()}` : ''}
                    </span>
                    <span className="tabular text-[13px] font-medium">{full(format, hp.value)}</span>
                    {compare ? <span className="tabular text-ash">Previous: {full(format, hp.previous ?? 0)}</span> : null}
                    {hp.detail ? <span className="tabular text-ash">{hp.detail}</span> : null}
                  </div>
                </>
              ) : null}
            </div>
            <div aria-hidden="true" className="relative h-3.5 text-[11px] text-graphite">
              {xLabels.map((i) => (
                <span
                  key={i}
                  className="absolute whitespace-nowrap"
                  style={{ left: `${(x(i) / W) * 100}%`, transform: i === 0 ? 'none' : i === points.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}
                >
                  {points[i]?.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** The dashboard's revenue line, against the period before. The last day or month is still running. */
export function RevenueChart({
  points,
  title,
  monthly,
}: {
  points: { label: string; value: number; previous: number; orders: number }[];
  title: string;
  monthly: boolean;
}) {
  const total = points.reduce((s, p) => s + p.value, 0);
  return (
    <TrendChart
      title="Revenue"
      note={`${title} · ${formatMoney(Math.round(total))} net of refunds`}
      className="flex-[2_1_520px]"
      partialLast
      partialLabel={monthly ? 'This month so far' : 'Today so far'}
      points={points.map((p) => ({ label: p.label, value: p.value, previous: p.previous, detail: `${p.orders} ${p.orders === 1 ? 'order' : 'orders'}` }))}
    />
  );
}

// ------------------------------------------------------------------ heatmap

// One hue (warm neutral), light to dark: more orders, darker cell. Zero sits on the surface.
const RAMP = SEQUENTIAL_RAMP;
const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const DOW = [6, 0, 1, 2, 3, 4, 5]; // Saturday first: the Bangladeshi working week

/** Orders by weekday and hour, Dhaka time. `grid[dow][hour]` with 0 = Sunday. */
export function Heatmap({ grid, title, note }: { grid: number[][]; title: string; note?: string }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...grid.flat());
  const step = (v: number) => (v <= 0 ? 0 : Math.min(RAMP.length - 1, 1 + Math.floor((v / max) * (RAMP.length - 1.0001))));
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const total = grid.flat().reduce((s, v) => s + v, 0);
  let peak = { d: 0, h: 0, v: -1 };
  for (const d of DOW) for (const h of hours) if (grid[d]![h]! > peak.v) peak = { d, h, v: grid[d]![h]! };
  const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return (
    <section aria-labelledby="heat-title" className="card flex min-w-0 flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h2 id="heat-title" className="text-[14px] font-medium tracking-normal">
            {title}
          </h2>
          {note ? <span className="text-[12px] text-graphite">{note}</span> : null}
        </div>
        <button type="button" onClick={() => setTable((t) => !t)} aria-pressed={table} className="btn btn-quiet h-8 px-3 text-[12px]">
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {table ? (
        <div className="max-h-[320px] overflow-auto rounded-control bg-faint">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-bone">
              <tr>
                <th scope="col" className="px-2 py-2 text-left font-medium">
                  Hour
                </th>
                {DOW.map((d, i) => (
                  <th key={d} scope="col" className="px-2 py-2 text-right font-medium">
                    {DAYS[i]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h} className="border-t border-hairline">
                  <th scope="row" className="tabular px-2 py-1.5 text-left font-normal">
                    {hourLabel(h)}
                  </th>
                  {DOW.map((d) => (
                    <td key={d} className="tabular px-2 py-1.5 text-right">
                      {grid[d]![h]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div
            role="img"
            aria-label={`${title}. ${total} orders. Busiest: ${DAYS[DOW.indexOf(peak.d)]} at ${hourLabel(peak.h)}, ${peak.v} orders.`}
            className="relative grid grid-cols-[36px_minmax(0,1fr)] gap-x-2"
            onMouseLeave={() => setHover(null)}
          >
            <div aria-hidden="true" className="grid grid-rows-7 gap-[3px] text-[11px] text-graphite">
              {DAYS.map((d) => (
                <span key={d} className="flex items-center">
                  {d}
                </span>
              ))}
            </div>
            <div aria-hidden="true" className="relative grid grid-cols-24 grid-rows-7 gap-[3px]">
              {DOW.map((d) =>
                hours.map((h) => {
                  const v = grid[d]![h]!;
                  const active = hover?.d === d && hover.h === h;
                  return (
                    <span
                      key={`${d}-${h}`}
                      onMouseEnter={() => setHover({ d, h })}
                      className={cn('h-6 min-w-0 rounded-[4px]', active && 'outline-2 outline-offset-1 outline-ink')}
                      style={{ background: RAMP[step(v)] }}
                    />
                  );
                }),
              )}
              {hover ? (
                <div
                  className="pointer-events-none absolute z-10 flex flex-col gap-[3px] rounded-[10px] bg-ink px-2.5 py-2 text-[11px] whitespace-nowrap text-paper"
                  style={{
                    left: `${((hover.h + 0.5) / 24) * 100}%`,
                    top: `${((DOW.indexOf(hover.d) + 1) / 7) * 100}%`,
                    transform: hover.h > 16 ? 'translate(calc(-100% - 8px), 6px)' : 'translate(8px, 6px)',
                  }}
                >
                  <span className="text-ash">
                    {DAYS[DOW.indexOf(hover.d)]} · {hourLabel(hover.h)}–{hourLabel((hover.h + 1) % 24)}
                  </span>
                  <span className="tabular text-[13px] font-medium">
                    {grid[hover.d]![hover.h]} {grid[hover.d]![hover.h] === 1 ? 'order' : 'orders'}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
          <div aria-hidden="true" className="grid grid-cols-[36px_minmax(0,1fr)] gap-x-2 text-[11px] text-graphite">
            <span />
            <div className="relative h-3.5">
              {[0, 6, 12, 18].map((h) => (
                <span key={h} className="tabular absolute" style={{ left: `${(h / 24) * 100}%` }}>
                  {hourLabel(h)}
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-graphite">
            <span>Fewer</span>
            <span aria-hidden="true" className="flex gap-[3px]">
              {RAMP.map((c) => (
                <span key={c} className="h-3 w-5 rounded-[3px]" style={{ background: c }} />
              ))}
            </span>
            <span>More orders</span>
          </div>
        </div>
      )}
    </section>
  );
}

