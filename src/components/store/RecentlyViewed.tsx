'use client';

import { useEffect, useState } from 'react';
import type { CardProduct } from './ProductCard';
import { ProductCardClient } from './ProductCardClient';

const KEY = 'el_recent';
const MAX = 8;

type Stored = Pick<CardProduct, 'id' | 'slug' | 'name' | 'price' | 'image'> & { tone: string };

const SLUG = /^[a-z0-9-]{1,80}$/;
const ID = /^[a-z0-9]{10,40}$/;
// Uploaded media, or the catalogue's own product photos.
const MEDIA = /^\/(media\/[a-f0-9]{32}|images\/products\/[a-z0-9-]{1,80}\/[a-z0-9-]{1,80})\.(jpg|jpeg|png|webp)$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Reads browser-local history defensively: it is user-controlled data. */
function read(): Stored[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[];
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is Stored => {
        const s = r as Stored;
        return !!s && ID.test(s.id) && SLUG.test(s.slug) && typeof s.name === 'string' && Number.isInteger(s.price) && HEX.test(s.tone);
      })
      .map((s) => ({ ...s, name: s.name.slice(0, 80), image: s.image && MEDIA.test(s.image) ? s.image : null }))
      .slice(0, MAX);
  } catch {
    return [];
  }
}

export function rememberViewed(p: Stored) {
  try {
    const next = [p, ...read().filter((r) => r.id !== p.id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage may be disabled */
  }
}

export function RecentlyViewed({ excludeId }: { excludeId?: string }) {
  const [items, setItems] = useState<Stored[]>([]);
  useEffect(() => {
    const saved = read().filter((r) => r.id !== excludeId).slice(0, 4);
    setItems(saved);
    if (saved.length < 2) return;
    // The saved copy is only a first draft: fetch each piece's current name, price and photo.
    // Older versions of the site saved some entries without a photo; this fills them in, and
    // drops pieces that are no longer in the shop.
    const ctrl = new AbortController();
    fetch(`/api/products/cards?ids=${saved.map((s) => s.id).join(',')}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { cards: Stored[] } | null) => {
        if (!d) return;
        setItems(d.cards);
        try {
          const fresh = new Map(d.cards.map((c) => [c.id, c]));
          const all = read();
          localStorage.setItem(KEY, JSON.stringify(all.flatMap((r) => (saved.some((s) => s.id === r.id) ? (fresh.has(r.id) ? [fresh.get(r.id)!] : []) : [r]))));
        } catch {
          /* storage may be disabled */
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [excludeId]);

  if (items.length < 2) return null;
  return (
    <section aria-labelledby="recently-viewed" className="px-gutter pb-16 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mb-5 flex items-baseline justify-between gap-4 md:mb-10">
        <h2 id="recently-viewed" className="text-[22px] leading-tight tracking-[-0.02em] md:text-[28px]">
          Recently viewed
        </h2>
        <button
          type="button"
          className="link inline-flex min-h-11 items-center"
          onClick={() => {
            localStorage.removeItem(KEY);
            setItems([]);
          }}
        >
          Clear
        </button>
      </div>
      <ul className="rail md:grid md:grid-cols-2 md:gap-x-4 md:gap-y-12 lg:grid-cols-4">
        {items.map((p) => (
          <li key={p.id} className="w-[42vw] md:w-auto">
            <ProductCardClient product={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}
