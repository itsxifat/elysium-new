import type { StoreSettings } from '@prisma/client';

// Moderation rules applied when a review is submitted. Pure, so it can be tested in isolation.

const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|shop|store|xyz|ru|info)\b)/i;
const SERVICE_RE = /\b(deliver(y|ed)?|shipping|shipped|courier|arriv(e|ed|al)|late|refund|customer service|never (came|arrived)|support)\b/i;

export type ModerationResult = { status: 'pending' | 'published'; flagReason: string };

export function moderateReview(
  input: { rating: number; title: string; body: string; verified: boolean },
  settings: Pick<StoreSettings, 'reviewAutoPublish' | 'reviewHoldLinks' | 'reviewHoldService'>,
): ModerationResult {
  const text = `${input.title} ${input.body}`;
  if (settings.reviewHoldLinks && LINK_RE.test(text)) {
    return { status: 'pending', flagReason: 'Contains a link.' };
  }
  if (settings.reviewHoldService && SERVICE_RE.test(text) && input.rating <= 3) {
    return { status: 'pending', flagReason: 'About delivery or service, not the product.' };
  }
  if (settings.reviewAutoPublish && input.verified && input.rating >= 4) {
    return { status: 'published', flagReason: '' };
  }
  return { status: 'pending', flagReason: '' };
}

export const REVIEW_TOPICS: { name: string; re: RegExp }[] = [
  { name: 'Fabric and feel', re: /\b(fabric|wool|cotton|soft|feel|material|quality|cashmere|linen)\b/i },
  { name: 'Fit', re: /\b(fit|fits|size|sized|sizing|cut|roomy|tight|loose)\b/i },
  { name: 'Warmth', re: /\b(warm|warmth|cold|winter|heavy)\b/i },
  { name: 'Sleeve length', re: /\bsleeves?\b/i },
  { name: 'Delivery', re: /\b(deliver(y|ed)?|shipping|arriv(e|ed))\b/i },
  { name: 'Colour', re: /\b(colou?r|shade|black|stone|white)\b/i },
];
