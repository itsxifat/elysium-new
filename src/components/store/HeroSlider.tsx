'use client';

import Image, { getImageProps } from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from '@/components/icons';
import { cn } from '@/lib/utils';

export type HeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
  /** Tall (2:3) version for phones; empty uses the wide image. */
  mobileImage: string;
};

const INTERVAL = 7000; // ms each slide stays up

/**
 * The home page hero: full-bleed campaign images that crossfade slowly, with the words set straight
 * on the photo in ink, left of centre, where every banner keeps a calm, light wall.
 * Phones get their own design: when every slide has a tall phone image, the hero fills the screen
 * and the words sit in ink over the calm lower third of the photo. Otherwise the wide photo comes
 * first and the words sit below it on the page.
 * No buttons, counter or progress bar: it moves on its own, and follows a swipe on touch screens.
 * It holds while a mouse rests on the words or keyboard focus is inside, and while the tab is
 * hidden. Not on hover over the whole hero: it fills the first screen, so a resting mouse would
 * stop it for good. People who ask for reduced motion still get every slide, as a plain crossfade
 * without the slow zoom or the rising text.
 * Every slide image is light at the top, so the black see-through header reads over all of them.
 * Only the current slide's image and the next one load, so the first paint stays light.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const count = slides.length;
  const multi = count > 1;
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false); // mouse on the words, or keyboard focus inside
  const [hidden, setHidden] = useState(false); // tab in the background
  const [said, setSaid] = useState(''); // read out after a swipe
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set([0]));
  const touch = useRef<{ x: number; y: number } | null>(null);

  const wrap = useCallback((i: number) => ((i % count) + count) % count, [count]);
  const next = useCallback(() => setIndex((i) => wrap(i + 1)), [wrap]);

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Load the current slide now and the next one shortly after, so it's ready to fade in.
  useEffect(() => {
    if (!multi) return;
    const after = (index + 1) % count;
    setLoaded((s) => (s.has(index) ? s : new Set(s).add(index)));
    const t = window.setTimeout(() => setLoaded((s) => (s.has(after) ? s : new Set(s).add(after))), 1500);
    return () => window.clearTimeout(t);
  }, [index, count, multi]);

  const running = multi && !held && !hidden;

  // Holding keeps the time left, so a slide never jumps the moment the pointer leaves.
  const remaining = useRef(INTERVAL);
  useEffect(() => {
    remaining.current = INTERVAL;
  }, [index]);
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const t = window.setTimeout(next, remaining.current);
    return () => {
      window.clearTimeout(t);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [running, next, index]);

  // Phone art only when every slide has it, so the layout never changes from one slide to the next.
  const phoneArt = slides.every((s) => s.mobileImage);

  return (
    <section
      aria-roledescription={multi ? 'carousel' : undefined}
      aria-label="Featured collections"
      className={cn(
        'relative flex touch-pan-y flex-col overflow-hidden md:min-h-[clamp(600px,60vw,880px)] md:flex-row md:items-center md:justify-start',
        phoneArt && 'h-svh min-h-[560px] justify-end md:h-auto',
      )}
      onFocus={(e) => {
        if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) setHeld(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse') touch.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start || !multi) return;
        const dx = e.clientX - start.x;
        if (Math.abs(dx) <= 50 || Math.abs(dx) <= Math.abs(e.clientY - start.y) * 1.5) return;
        const to = wrap(index + (dx < 0 ? 1 : -1));
        setIndex(to);
        setSaid(`${slides[to]!.title}, ${to + 1} of ${count}`);
      }}
    >
      {/* Photos. Wide screens: full bleed behind the words, cropped from the bottom, never the top,
          so heads stay in and the light top of each image sits under the header. Phones: the tall
          phone image fills the screen; without one, the wide image sits in a 4:5 frame above. */}
      <div
        aria-hidden="true"
        className={cn('w-full md:absolute md:inset-0', phoneArt ? 'absolute inset-0' : 'relative aspect-[4/5] md:aspect-auto')}
        style={{ background: 'radial-gradient(120% 90% at 62% 30%, #F0EEEA 0%, #DAD6CF 100%)' }}
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            className={cn(
              'absolute inset-0 transition-opacity duration-[1400ms] ease-[cubic-bezier(0.4,0,0.2,1)]',
              i === index ? 'opacity-100' : 'opacity-0',
            )}
          >
            {s.image && loaded.has(i) ? <SlidePhoto slide={s} first={i === 0} current={i === index} phoneArt={phoneArt} /> : null}
          </div>
        ))}
      </div>

      {/* The words. Every slide's text shares one grid cell, so the block keeps the height of the
          longest and the title never jumps between slides. Only the current one is the page's h1;
          the others are hidden from readers and keyboards. The text follows its photo in a beat later. */}
      <div
        onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHeld(false)}
        className={cn(
          'px-gutter relative grid w-full md:w-auto md:max-w-[min(600px,52%)] md:py-0 md:pt-20',
          phoneArt ? 'pb-[max(36px,calc(env(safe-area-inset-bottom)+24px))]' : 'py-10',
        )}
      >
        {slides.map((s, i) => {
          const on = i === index;
          const Title = on ? 'h1' : 'p';
          return (
            <div
              key={s.id}
              inert={!on}
              aria-hidden={on ? undefined : true}
              role={multi ? 'group' : undefined}
              aria-roledescription={multi ? 'slide' : undefined}
              aria-label={multi ? `${i + 1} of ${count}` : undefined}
              className={cn(
                'col-start-1 row-start-1 flex flex-col items-start transition-[opacity,transform] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:transition-opacity',
                on ? 'translate-y-0 opacity-100 delay-300' : 'pointer-events-none translate-y-1.5 opacity-0',
              )}
            >
              <span className="text-[12px] text-body">{s.eyebrow}</span>
              <Title className="mt-4 text-[clamp(40px,4.4vw,68px)] leading-[0.95] tracking-[-0.04em] text-ink">{s.title}</Title>
              {s.body ? <p className="mt-5 max-w-[34ch] text-[15px] leading-relaxed text-body">{s.body}</p> : null}
              <Link href={s.ctaHref} className="arrow-link mt-7 text-ink">
                <span>{s.ctaLabel}</span>
                <ArrowRight />
              </Link>
            </div>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </section>
  );
}

const ZOOM = 'transition-transform duration-[9000ms] ease-out motion-reduce:scale-100 motion-reduce:transition-none';

/**
 * One slide's photo. With phone art it is a <picture>: the tall image below md, the wide one above,
 * each resized by Next (getImageProps), so a phone never downloads the wide image or the reverse.
 */
function SlidePhoto({ slide, first, current, phoneArt }: { slide: HeroSlide; first: boolean; current: boolean; phoneArt: boolean }) {
  const zoom = current ? 'scale-100' : 'scale-[1.03]';
  const eager = first ? ({ loading: 'eager', fetchPriority: 'high' } as const) : {};
  if (!phoneArt) {
    return (
      <Image
        src={slide.image}
        alt=""
        fill
        sizes="100vw"
        {...eager}
        className={cn('object-cover object-[90%_center] md:origin-top md:object-[70%_top]', ZOOM, zoom)}
      />
    );
  }
  const common = { alt: '', sizes: '100vw', quality: 90, ...eager };
  const wide = getImageProps({ ...common, src: slide.image, width: 1536, height: 864 }).props;
  const { srcSet: tall, ...img } = getImageProps({ ...common, src: slide.mobileImage, width: 1024, height: 1536 }).props;
  return (
    <picture>
      <source media="(min-width: 761px)" srcSet={wide.srcSet} sizes="100vw" />
      <source media="(max-width: 760px)" srcSet={tall} sizes="100vw" />
      {/* eslint-disable-next-line @next/next/no-img-element -- the img of a Next-optimised <picture> */}
      <img {...img} alt="" className={cn('absolute inset-0 h-full w-full object-cover object-center md:origin-top md:object-[70%_top]', ZOOM, zoom)} />
    </picture>
  );
}
