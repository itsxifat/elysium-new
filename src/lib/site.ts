export const SITE_NAME = 'Elysium';
export const SITE_TAGLINE = 'Considered clothing in black, white and every shade between.';
export const SITE_DESCRIPTION =
  'Elysium is a premium clothing label from Dhaka: panjabi, kurta, tailoring, shirting and essentials in black, white and every shade between. Delivered across Bangladesh, cash on delivery.';

export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function absoluteUrl(path = '/'): string {
  return siteUrl() + (path.startsWith('/') ? path : `/${path}`);
}
