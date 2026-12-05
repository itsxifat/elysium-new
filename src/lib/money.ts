// Money is stored as integer poisha (1 taka = 100 poisha) so arithmetic never drifts.
// Prices are shown in Bangladeshi taka with South Asian digit grouping: ৳1,25,000.

export const CURRENCY = 'BDT';
export const CURRENCY_SYMBOL = '৳';

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(fraction: boolean) {
  const key = fraction ? 'f' : 'w';
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: fraction ? 2 : 0,
      maximumFractionDigits: fraction ? 2 : 0,
    });
    formatters.set(key, f);
  }
  return f;
}

/** Formats an amount in poisha as taka. Whole-taka amounts drop the ".00" unless `cents` is forced. */
export function formatMoney(amount: number, opts: { cents?: boolean } = {}): string {
  const showFraction = opts.cents ?? amount % 100 !== 0;
  const sign = amount < 0 ? '−' : '';
  return `${sign}${CURRENCY_SYMBOL}${formatter(showFraction).format(Math.abs(amount) / 100)}`;
}

/** Rounded to whole taka: for averages and totals where poisha are noise. */
export function formatTaka(amount: number): string {
  return formatMoney(Math.round(amount / 100) * 100);
}

/** Short form for chart axes and tiles: ৳950, ৳12.5k, ৳3.2L (lakh), ৳1.1Cr (crore). */
export function formatMoneyCompact(amount: number): string {
  const taka = amount / 100;
  const abs = Math.abs(taka);
  const fmt = (n: number, unit: string) => `${CURRENCY_SYMBOL}${Number(n.toFixed(n < 10 ? 1 : 0))}${unit}`;
  if (abs >= 1e7) return fmt(taka / 1e7, 'Cr');
  if (abs >= 1e5) return fmt(taka / 1e5, 'L');
  if (abs >= 1e3) return fmt(taka / 1e3, 'k');
  return `${CURRENCY_SYMBOL}${Math.round(taka)}`;
}

/** Parses "6800", "৳6,800", "Tk 1,25,000.50" etc. into poisha. Returns null for empty or invalid input. */
export function parseMoney(input: string | null | undefined): number | null {
  if (input == null) return null;
  const cleaned = String(input).replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Poisha to a plain "6800" / "6800.50" string for form inputs. */
export function centsToInput(amount: number | null | undefined): string {
  if (amount == null) return '';
  return amount % 100 === 0 ? String(amount / 100) : (amount / 100).toFixed(2);
}
