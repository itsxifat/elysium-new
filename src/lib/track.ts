// First-party, cookieless analytics: client side. No identifiers leave the browser; the server
// only adds to daily counters. A "session" lives in sessionStorage and ends when the tab closes.

export const SOURCES = ['direct', 'organic', 'social', 'paid', 'email', 'referral'] as const;
export type TrafficSource = (typeof SOURCES)[number];
export const DEVICES = ['mobile', 'tablet', 'desktop'] as const;
export type Device = (typeof DEVICES)[number];

export const SOURCE_LABELS: Record<TrafficSource, string> = {
  direct: 'Direct',
  organic: 'Search',
  social: 'Social',
  paid: 'Paid ads',
  email: 'Email & SMS',
  referral: 'Referral',
};

export const DEVICE_LABELS: Record<Device, string> = { mobile: 'Mobile', tablet: 'Tablet', desktop: 'Desktop' };

export type TrackEvent = 'pv' | 'product' | 'bag' | 'checkout';

type Session = { source: TrafficSource; device: Device; sent: boolean };

const KEY = 'el_s';
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|yandex|baidu|ecosia)\./;
const SOCIAL = /(^|\.)(facebook|fb|instagram|messenger|t|twitter|x|tiktok|youtube|linkedin|pinterest|reddit|threads)\.(com|co|me|net)$|^l\.facebook\.com$|^lm\.facebook\.com$/;

function classify(): TrafficSource {
  const url = new URL(location.href);
  const medium = (url.searchParams.get('utm_medium') ?? '').toLowerCase();
  const source = (url.searchParams.get('utm_source') ?? '').toLowerCase();
  if (/cpc|ppc|paid|display|^ads?$/.test(medium) || url.searchParams.has('gclid')) return 'paid';
  if (/email|sms|newsletter/.test(medium) || /newsletter|sms/.test(source)) return 'email';
  if (/social/.test(medium)) return 'social';
  let host = '';
  try {
    host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : '';
  } catch {
    host = '';
  }
  if (!host || host === location.hostname.replace(/^www\./, '')) return 'direct';
  if (SEARCH.test(host)) return 'organic';
  if (SOCIAL.test(host)) return 'social';
  return 'referral';
}

function device(): Device {
  const ua = navigator.userAgent;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** The visit's channel and device, starting a new session on the first call in this tab. */
export function session(): Session {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Session;
  } catch {
    // storage disabled: fall through and classify every time
  }
  const s: Session = { source: classify(), device: device(), sent: false };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
  return s;
}

/** Sends one counter event. Fire-and-forget; never throws. */
export function track(event: TrackEvent, data: { productId?: string } = {}): void {
  try {
    if (typeof navigator === 'undefined' || navigator.webdriver) return;
    const s = session();
    const body = JSON.stringify({ e: event, s: s.source, d: s.device, n: !s.sent, p: data.productId });
    if (!s.sent) sessionStorage.setItem(KEY, JSON.stringify({ ...s, sent: true }));
    const blob = new Blob([body], { type: 'text/plain' });
    if (!navigator.sendBeacon?.('/api/t', blob)) {
      void fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
    }
  } catch {
    /* analytics must never break the page */
  }
}
