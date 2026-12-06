'use client';

import Image from 'next/image';
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { addToBag } from '@/actions/cart';
import { requestStockAlert } from '@/actions/engage';
import { BellIcon, CloseIcon, ReturnIcon, TruckIcon } from '@/components/icons';
import type { ProductDetail } from '@/lib/catalog';
import { formatMoney } from '@/lib/money';
import { FIT_LABELS, LOW_STOCK } from '@/lib/taxonomy';
import { STUDIO_LIGHT, STUDIO_STONE, placeholderStyle } from '@/lib/tones';
import { track } from '@/lib/track';
import { cn, deliveryWindow, formatWindow } from '@/lib/utils';
import { rememberViewed } from './RecentlyViewed';
import { onScrollFrame } from './scroll';
import { patchSession, toast } from './session';
import { SizeGuide } from './SizeGuide';
import { WishlistButton } from './WishlistButton';

type Props = {
  product: ProductDetail;
  rating: { average: number; count: number };
  fitAverage: number | null;
  freeShippingThreshold: number;
  returnWindowDays: number;
};


export function ProductView({ product, rating, fitAverage, freeShippingThreshold, returnWindowDays }: Props) {
  const [colourName, setColourName] = useState(() => product.colours.find((c) => c.sizes.some((s) => s.stock > 0))?.name ?? product.colours[0]?.name ?? '');
  const [size, setSize] = useState<string | null>(null);
  const [needSize, setNeedSize] = useState(false);
  const [live, setLive] = useState<Record<string, number> | null>(null);
  const [pending, startTransition] = useTransition();
  const [added, setAdded] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [eta, setEta] = useState<string | null>(null);
  const [showBar, setShowBar] = useState(false);
  const [slide, setSlide] = useState(0); // phone gallery position, for the dots
  const buyRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  const colour = product.colours.find((c) => c.name === colourName) ?? product.colours[0]!;
  const stockOf = (variantId: string, fallback: number) => live?.[variantId] ?? fallback;
  const sizes = colour.sizes.map((s) => ({ ...s, stock: stockOf(s.variantId, s.stock) }));
  const selected = sizes.find((s) => s.size === size) ?? null;
  const oneSize = sizes.length === 1 && sizes[0]!.size === 'One size';
  const chosen = oneSize ? sizes[0]! : selected;
  const soldOut = sizes.every((s) => s.stock <= 0);

  // Live stock: the page is cached, so availability is refreshed in the browser.
  useEffect(() => {
    fetch(`/api/products/${product.id}/stock`)
      .then((r) => r.json())
      .then((d: { stock: Record<string, number> }) => setLive(d.stock))
      .catch(() => {});
    rememberViewed({ id: product.id, slug: product.slug, name: product.name, price: product.price, image: product.images[0]?.url ?? null, tone: product.colours[0]?.hex ?? '#D9D5CE' });
    setEta(formatWindow(deliveryWindow('standard', 'dhaka', new Date())));
  }, [product]);

  useEffect(() => {
    track('product', { productId: product.id });
  }, [product.id]);

  // The phone bag bar shows once the size buttons are above the screen. Checked on scroll (once a
  // frame) rather than with an IntersectionObserver, which misses a jump straight past them, as
  // when the reviews link is tapped.
  useEffect(() => onScrollFrame(() => setShowBar((buyRef.current?.getBoundingClientRect().bottom ?? 1) < 0)), []);

  const images = colour.images.length ? colour.images : [];
  const tiles = images.length ? images : [0, 1, 2, 3].map(() => null);

  // A new colour brings new photos: start its gallery from the first one.
  useEffect(() => {
    galleryRef.current?.scrollTo({ left: 0 });
    setSlide(0);
  }, [colourName]);

  function add() {
    if (!chosen) {
      setNeedSize(true);
      buyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    startTransition(async () => {
      const res = await addToBag(chosen.variantId, 1);
      if (res.count != null) patchSession({ bag: res.count });
      if (res.ok) {
        track('bag', { productId: product.id });
        setAdded(true);
        setTimeout(() => setAdded(false), 2400);
        toast(`${product.name} — ${colour.name}${oneSize ? '' : `, ${chosen.size}`} added to your bag.`, { href: '/bag', label: 'View bag' });
      } else {
        toast(res.message);
      }
    });
  }

  const fitLabel = fitAverage != null ? FIT_LABELS[Math.round(fitAverage)] : null;
  const label = pending ? 'Adding…' : added ? 'Added to bag' : chosen && chosen.stock <= 0 ? 'Sold out' : 'Add to bag';

  return (
    <>
      <section className="px-gutter flex flex-wrap items-start gap-x-16 gap-y-6 pb-14 md:gap-y-10 md:pb-[clamp(80px,8.9vw,128px)]">
        {/* Gallery. Wide screens: a two-up grid. Phones: edge-to-edge photos, one at a time, that
            swipe, with quiet dots to show where you are. */}
        <div className="relative -mx-[clamp(20px,2.8vw,40px)] min-w-0 flex-[7_1_560px] md:mx-0">
          <div
            ref={galleryRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth) setSlide(Math.round(el.scrollLeft / el.clientWidth));
            }}
            className="flex snap-x snap-mandatory overflow-x-auto md:grid md:grid-cols-2 md:gap-1.5 md:overflow-visible"
            aria-label={`${product.name} images`}
          >
            {tiles.map((img, i) => (
              <button
                key={img ? img.url : i}
                type="button"
                disabled={!img}
                onClick={() => img && setZoom(i)}
                aria-label={img ? `Enlarge image ${i + 1}: ${img.alt}` : undefined}
                className={cn('ph relative aspect-[4/5] w-full shrink-0 snap-start snap-always max-md:rounded-none md:w-auto', img && 'cursor-zoom-in')}
                style={img ? undefined : i < 2 ? placeholderStyle(colour.hex) : i === 2 ? STUDIO_LIGHT : STUDIO_STONE}
              >
                {img ? (
                  <Image src={img.url} alt={img.alt} fill priority={i < 2} sizes="(max-width: 760px) 100vw, 30vw" className="object-cover" />
                ) : (
                  <span role="img" aria-label={`${product.name} in ${colour.name}`} className="absolute inset-0" />
                )}
              </button>
            ))}
          </div>
          {tiles.length > 1 ? (
            <div aria-hidden="true" className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-paper/80 px-2.5 py-2 backdrop-blur-sm md:hidden">
              {tiles.map((_, i) => (
                <span key={i} className={cn('h-1.5 rounded-full transition-all duration-300', i === slide ? 'w-4 bg-ink' : 'w-1.5 bg-ink/25')} />
              ))}
            </div>
          ) : null}
        </div>

        {/* Purchase panel */}
        <div className="flex max-w-[520px] min-w-0 flex-[5_1_380px] flex-col gap-6 md:sticky md:gap-7 md:top-[calc(var(--header-h,64px)+24px)]">
          <div className="flex flex-col gap-2.5">
            <span className="text-[12px] text-graphite">
              {[product.badge, product.categoryLabel].filter(Boolean).join(' — ')}
            </span>
            <h1 className="text-[clamp(24px,2.2vw,32px)] leading-[1.1] tracking-[-0.025em]">{product.name}</h1>
            <p className="tabular text-[16px]">
              {product.compareAt && product.compareAt > product.price ? (
                <>
                  {formatMoney(product.price)} <s className="ml-1.5 text-graphite">{formatMoney(product.compareAt)}</s>
                </>
              ) : (
                formatMoney(product.price)
              )}
            </p>
            {rating.count > 0 ? (
              <a href="#reviews" className="mt-1 inline-flex min-h-8 items-center gap-2.5 self-start text-[13px]" aria-label={`Rated ${rating.average} out of 5 from ${rating.count} reviews. Read reviews`}>
                <Squares value={rating.average} size={11} />
                <span className="font-medium">{rating.average.toFixed(1)}</span>
                <span className="text-graphite underline underline-offset-4">{rating.count} reviews</span>
              </a>
            ) : null}
          </div>

          {/* Colour */}
          <div className="flex flex-col gap-3 border-t border-hairline pt-6">
            <div className="flex gap-2 text-[13px]">
              <span className="font-medium">Colour</span>
              <span className="text-graphite">{colour.name}</span>
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Colour">
              {product.colours.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={c.name === colour.name}
                  aria-label={c.name}
                  title={c.name}
                  onClick={() => {
                    setColourName(c.name);
                    setNeedSize(false);
                  }}
                  className={cn('h-12 w-12 rounded-full border bg-paper p-1', c.name === colour.name ? 'border-ink' : 'border-line hover:border-field')}
                >
                  <span className="block h-full w-full rounded-full shadow-[inset_0_0_0_1px_rgba(17,17,17,0.1)]" style={{ background: c.hex }} />
                </button>
              ))}
            </div>
          </div>

          {/* Size */}
          <div ref={buyRef} className="flex flex-col gap-3">
            {!oneSize ? (
              <>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium" id="size-label">
                    Size
                  </span>
                  <SizeGuide category={product.category} />
                </div>
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${Math.min(6, Math.max(4, sizes.length))}, minmax(0, 1fr))` }}
                  role="group"
                  aria-labelledby="size-label"
                >
                  {sizes.map((s) => {
                    const out = s.stock <= 0;
                    return (
                      <button
                        key={s.size}
                        type="button"
                        aria-pressed={s.size === size}
                        aria-label={out ? `${s.size}, sold out — get notified` : s.stock <= LOW_STOCK ? `${s.size}, only ${s.stock} left` : s.size}
                        data-unavailable={out}
                        onClick={() => {
                          setSize(s.size);
                          setNeedSize(false);
                        }}
                        className="opt h-12 min-w-0 px-0"
                      >
                        {s.size}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
            <div className="min-h-5 text-[12px]" aria-live="polite">
              {needSize ? (
                <span role="status" className="font-medium">
                  Choose a size to add this to your bag.
                </span>
              ) : chosen && chosen.stock > 0 && chosen.stock <= LOW_STOCK ? (
                <span className="font-medium text-attention">Only {chosen.stock} left in {chosen.size === 'One size' ? colour.name : `size ${chosen.size}`}.</span>
              ) : fitLabel ? (
                <span className="flex items-center gap-2 text-graphite">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink" />
                  Most customers say this {/^runs /i.test(fitLabel) ? fitLabel.toLowerCase() : `fits ${fitLabel.toLowerCase()}`}.
                </span>
              ) : null}
            </div>
          </div>

          {/* Actions */}
          {chosen && chosen.stock <= 0 ? (
            <NotifyMe variantId={chosen.variantId} label={`${colour.name}${oneSize ? '' : `, ${chosen.size}`}`} />
          ) : (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={add}
                disabled={pending || soldOut}
                aria-disabled={pending}
                className="btn btn-primary btn-lg flex-1 tracking-[0.01em]"
              >
                {soldOut ? 'Sold out in this colour' : label}
              </button>
              <WishlistButton productId={product.id} name={product.name} className="h-[52px] w-[52px] rounded-full border border-line hover:border-ink" />
            </div>
          )}

          <ul className="-mt-2 flex flex-col gap-2.5 text-[13px] text-body">
            <li className="flex items-start gap-3">
              <TruckIcon size={18} className="mt-px shrink-0" />
              <span>
                {product.price >= freeShippingThreshold ? 'Free delivery' : 'Delivery'} inside Dhaka
                {eta ? (
                  <>
                    {' '}
                    by <span className="text-ink">{eta.split(' – ').map((d, i) => (
                      // each date stays whole; the line may break only at the dash
                      <Fragment key={d}>
                        {i ? ' – ' : ''}
                        <span className="whitespace-nowrap">{d}</span>
                      </Fragment>
                    ))}</span>
                  </>
                ) : ' in 1–2 working days'}
                <span className="text-graphite"> · rest of Bangladesh 3–5 days</span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ReturnIcon size={18} className="mt-px shrink-0" />
              <span>Cash on delivery, bKash or Nagad · exchanges within {returnWindowDays} days</span>
            </li>
          </ul>

          <div>
            {product.description ? (
              <details className="disclosure" open>
                <summary>Description</summary>
                <div className="disclosure-body max-w-[52ch]">
                  <p>{product.description}</p>
                  {product.details.length ? (
                    <ul className="mt-3 flex list-['—_'] flex-col gap-1 pl-5">
                      {product.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </details>
            ) : null}
            {product.sizeFit ? (
              <details className="disclosure">
                <summary>Size &amp; fit</summary>
                <p className="disclosure-body max-w-[52ch]">{product.sizeFit}</p>
              </details>
            ) : null}
            {product.composition || product.care ? (
              <details className="disclosure">
                <summary>Composition &amp; care</summary>
                <div className="disclosure-body max-w-[52ch]">
                  {product.composition ? <p>{product.composition}</p> : null}
                  {product.care ? <p className="mt-2">{product.care}</p> : null}
                </div>
              </details>
            ) : null}
            <details className="disclosure">
              <summary>Delivery &amp; returns</summary>
              <div className="disclosure-body max-w-[52ch]">
                <p>
                  We deliver to all 64 districts. Inside Dhaka in 1–2 working days, the rest of Bangladesh in 3–5. Free delivery on orders over {formatMoney(freeShippingThreshold)};
                  next-day express delivery is available in Dhaka.
                </p>
                <p className="mt-2">
                  Pay cash on delivery and check your parcel before you pay, or pay by bKash, Nagad or card. Exchange or return unworn pieces within {returnWindowDays} days of
                  delivery.
                </p>
                <p className="mt-2 text-graphite">Style code {product.sku}</p>
              </div>
            </details>
          </div>
        </div>
      </section>

      {/* Phones: once the size buttons scroll away, the bag button waits at the bottom of the screen. */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 bg-paper/95 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgb(17_17_17/0.07)] backdrop-blur-md transition-transform duration-200 md:hidden',
          showBar ? 'translate-y-0' : 'translate-y-full',
        )}
        aria-hidden={!showBar}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{product.name}</p>
          <p className="tabular text-[12px] text-graphite">
            {formatMoney(product.price)} · {colour.name}
            {chosen && !oneSize ? `, ${chosen.size}` : ''}
          </p>
        </div>
        <button type="button" tabIndex={showBar ? 0 : -1} onClick={add} disabled={pending || soldOut} className="btn btn-primary px-6">
          {chosen ? label : 'Choose size'}
        </button>
      </div>

      {zoom != null && images[zoom] ? (
        <Lightbox images={images} index={zoom} onIndex={setZoom} onClose={() => setZoom(null)} />
      ) : null}
    </>
  );
}

function Squares({ value, size }: { value: number; size: number }) {
  return (
    <span aria-hidden="true" className="flex gap-[3px]">
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="relative overflow-hidden rounded-full bg-line" style={{ width: size, height: size }}>
          <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${Math.max(0, Math.min(1, value - i + 1)) * 100}%` }} />
        </span>
      ))}
    </span>
  );
}

function NotifyMe({ variantId, label }: { variantId: string; label: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 rounded-card bg-bone p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setState(await requestStockAlert(variantId, email)));
      }}
    >
      <p className="flex items-center gap-2 text-[13px] font-medium">
        <BellIcon /> {label} is sold out
      </p>
      {state?.ok ? (
        <p role="status" className="text-[13px] text-body">
          {state.message}
        </p>
      ) : (
        <>
          <p className="text-[13px] text-graphite">Leave your email and we’ll let you know the moment it’s back.</p>
          <div className="flex gap-1.5">
            <label htmlFor="notify-email" className="sr-only">
              Email address
            </label>
            <input
              id="notify-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field min-w-0 flex-1"
            />
            <button type="submit" disabled={pending} className="btn btn-primary h-12">
              {pending ? 'Saving…' : 'Notify me'}
            </button>
          </div>
          {state && !state.ok ? (
            <p role="alert" className="error-text mt-0">
              {state.message}
            </p>
          ) : null}
        </>
      )}
    </form>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: { url: string; alt: string }[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const go = useMemo(() => (d: number) => onIndex((index + d + images.length) % images.length), [index, images.length, onIndex]);
  const touch = useRef<number | null>(null);
  return (
    <dialog
      ref={ref}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-paper p-0"
      aria-label="Image viewer"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <div
        className="relative h-full w-full touch-pan-y"
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') touch.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const start = touch.current;
          touch.current = null;
          if (start == null || images.length < 2) return;
          const dx = e.clientX - start;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <Image src={images[index]!.url} alt={images[index]!.alt} fill sizes="100vw" className="object-contain" />
        <button type="button" onClick={onClose} className="icon-btn absolute top-[max(16px,env(safe-area-inset-top))] right-4 bg-paper" aria-label="Close image viewer">
          <CloseIcon />
        </button>
        {images.length > 1 ? (
          <div className="absolute inset-x-0 bottom-[max(24px,env(safe-area-inset-bottom))] flex items-center justify-center gap-4 text-[13px]">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(-1)}>
              Previous
            </button>
            <span className="tabular">
              {index + 1} / {images.length}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(1)}>
              Next
            </button>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
