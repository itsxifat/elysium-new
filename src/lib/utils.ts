export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

// All dates are shown in Bangladesh time, whatever the server's time zone. Dhaka is UTC+6 all year.
export const TIME_ZONE = 'Asia/Dhaka';
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE });
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: TIME_ZONE });
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TIME_ZONE });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TIME_ZONE });

export function formatDate(d: Date | string): string {
  return dateFmt.format(new Date(d));
}

export function formatShortDate(d: Date | string): string {
  return shortFmt.format(new Date(d));
}

/** "Sat 5 Dec" */
export function formatDay(d: Date | string): string {
  return dayFmt.format(new Date(d));
}

export function formatTime(d: Date | string): string {
  return timeFmt.format(new Date(d));
}

/** Days since the epoch, counted in Dhaka time. */
export function dhakaDayNumber(d: Date | string): number {
  return Math.floor((new Date(d).getTime() + DHAKA_OFFSET_MS) / DAY_MS);
}

/** Midnight in Dhaka at the start of the given day, as a UTC instant. */
export function startOfDhakaDay(d: Date | string): Date {
  return new Date(dhakaDayNumber(d) * DAY_MS - DHAKA_OFFSET_MS);
}

/** The last millisecond of today (or the given day) in Dhaka. */
export function endOfDhakaDay(d: Date | string = new Date()): Date {
  return new Date(startOfDhakaDay(d).getTime() + DAY_MS - 1);
}

/** 0 = Sunday … 5 = Friday, in Dhaka. */
export function dhakaWeekday(d: Date | string): number {
  return (dhakaDayNumber(d) + 4) % 7; // 1 Jan 1970 was a Thursday
}

/** "Today, 10:42", "Yesterday, 18:12" or "30 Nov, 12:05", in Dhaka time. */
export function formatWhen(d: Date | string, now = new Date()): string {
  const date = new Date(d);
  const diff = dhakaDayNumber(now) - dhakaDayNumber(date);
  const time = timeFmt.format(date);
  if (diff <= 0) return `Today, ${time}`;
  if (diff === 1) return `Yesterday, ${time}`;
  return `${shortFmt.format(date)}, ${time}`;
}

export function addDays(d: Date, days: number): Date {
  return new Date(new Date(d).getTime() + days * DAY_MS);
}

/** Friday is the weekend in Bangladesh; couriers deliver on Saturdays. */
export function isWorkingDay(d: Date): boolean {
  return dhakaWeekday(d) !== 5;
}

/** Working days ahead, skipping Fridays. */
export function addWorkingDays(from: Date, n: number): Date {
  let d = new Date(from);
  let left = n;
  while (left > 0) {
    d = addDays(d, 1);
    if (isWorkingDay(d)) left--;
  }
  return d;
}

/** Delivery promise for a zone and method, as a pair of dates. */
export function deliveryWindow(method: string, zone: string, from: Date): [Date, Date] {
  const [a, b] =
    zone === 'outside' ? [3, 5] : method === 'express' ? [1, 1] : [1, 2];
  return [addWorkingDays(from, a), addWorkingDays(from, b)];
}

/** "Sat 5 Dec" or "Sat 5 – Mon 7 Dec". */
export function formatWindow([from, to]: [Date, Date]): string {
  if (dhakaDayNumber(from) === dhakaDayNumber(to)) return formatDay(from);
  return `${formatDay(from)} – ${formatDay(to)}`;
}

/** Luhn checksum for card numbers. */
export function luhnValid(digits: string): boolean {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

export function cardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^6/.test(digits)) return 'Discover';
  return 'Card';
}

/** Safe for embedding JSON inside a <script> tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/** Only allow same-site relative paths for post-login redirects (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = '/account'): string {
  if (!next || typeof next !== 'string') return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
