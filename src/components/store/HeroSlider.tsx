'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '@/components/icons';
import { cn } from '@/lib/utils';
import { HERO_TONE_EVENT } from './hero-tone';

export type HeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
  /** Dark at the top: the see-through header turns white while this slide shows. */
  dark: boolean;
};

const INTERVAL = 7000; // ms each slide stays up while playing
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The home page hero: full-bleed campaign images that crossfade, with the ink panel bottom-left.
 * Plays on its own, pauses on hover, focus, a hidden tab or the pause button, and starts paused
 * for people who ask for reduced motion. Swipe on touch screens; arrow keys inside the controls.
 * Only the current slide's image and the next one load, so the first paint stays light.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [stopped, setStopped] = useState(false); // pause button, or reduced motion
  const [held, setHeld] = useState(false); // hover or keyboard focus inside
  const [hidden, setHidden] = useState(false); // tab in the background
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set([0]));
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) setStopped(true);
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Load the current slide now and the next one shortly after, so it's ready to fade in.
  useEffect(() => {
    if (count < 2) return;
    setLoaded((s) => (s.has(index) ? s : new Set(s).add(index)));
    const t = window.setTimeout(() => setLoaded((s) => (s.has((index + 1) % count) ? s : new Set(s).add((index + 1) % count))), 1500);
    return () => window.clearTimeout(t);
  }, [index, count]);

  const slide = slides[index]!;
  const multi = count > 1;

  useEffect(() => {
    const tone = slide.dark ? 'dark' : 'light';
    document.documentElement.dataset.heroTone = tone;
    window.dispatchEvent(new CustomEvent(HERO_TONE_EVENT, { detail: tone }));
  }, [slide.dark]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset.heroTone;
      window.dispatchEvent(new CustomEvent(HERO_TONE_EVENT, { detail: 'light' }));
    },
    [],
  );
  const running = multi && !stopped && !held && !hidden;

  // Advance on a timer rather than on the progress bar's animationend: reduced-motion settings cut
  // every animation to ~0 ms, which would otherwise race through the slides. Pausing keeps the time
  // left, so the timer and the (paused) bar stay in step.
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
  }, [running, next]);

  return (
    <section
      aria-roledescription={multi ? 'carousel' : undefined}
      aria-label="Featured collections"
      className="px-gutter relative flex min-h-[max(600px,calc(100svh-52px))] touch-pan-y items-end sm:min-h-[clamp(600px,60vw,880px)] overflow-hidden pt-32 pb-[clamp(20px,2.8vw,40px)]"
      style={{ background: 'radial-gradient(120% 90% at 62% 30%, #F0EEEA 0%, #DAD6CF 100%)' }}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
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
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) (dx < 0 ? next : prev)();
      }}
    >
      {slides.map((s, i) => (
        <div
          key={s.id}
          aria-hidden="true"
          className={cn('absolute inset-0 transition-opacity duration-[1100ms] ease-out motion-reduce:transition-none', i === index ? 'opacity-100' : 'opacity-0')}
        >
          {s.image && loaded.has(i) ? (
            <Image
              src={s.image}
              alt=""
              fill
              priority={i === 0}
              sizes="100vw"
              className={cn(
                'object-cover object-[90%_center] transition-transform duration-[8000ms] ease-out motion-reduce:transition-none sm:object-[70%_center]',
                i === index ? 'scale-100' : 'scale-[1.04]',
              )}
            />
          ) : null}
          {/* A faint wash under the see-through header, in the header's own tone, so the logo and
              menu stay readable over hair, plants or dark glass. Fades with its slide. */}
          {s.image ? (
            <span
              className={cn(
                'pointer-events-none absolute inset-x-0 top-0 h-28 sm:h-24',
                s.dark
                  ? 'bg-[linear-gradient(to_bottom,rgba(17,17,17,0.55),rgba(17,17,17,0))]'
                  : 'bg-[linear-gradient(to_bottom,rgba(240,238,234,0.7),rgba(240,238,234,0))]',
              )}
            />
          ) : null}
        </div>
      ))}

      {/* Phones: no panel, the text sits on the photo over a soft dark gradient. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-[linear-gradient(to_top,rgba(17,17,17,0.9)_0%,rgba(17,17,17,0.72)_42%,rgba(17,17,17,0)_100%)] sm:hidden"
      />

      <div className="dark relative flex w-full flex-col gap-6 text-paper sm:aspect-square sm:w-[min(400px,100%)] sm:justify-between sm:rounded-card sm:bg-ink sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <span key={`eyebrow-${index}`} className="hero-fade text-[12px] text-paper/80 sm:text-ash">
            {slide.eyebrow}
          </span>
          {multi ? (
            <span className="tabular text-[12px] text-paper/80 sm:text-ash" aria-hidden="true">
              {pad(index + 1)} / {pad(count)}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          {/* The live region stays mounted; only its content changes, so readers hear each new slide. */}
          <div aria-live={multi && !running ? 'polite' : 'off'}>
            <div
              key={`slide-${index}`}
              className="hero-fade flex flex-col items-start gap-5"
              role={multi ? 'group' : undefined}
              aria-roledescription={multi ? 'slide' : undefined}
              aria-label={multi ? `${index + 1} of ${count}` : undefined}
            >
              <h1 className="text-[clamp(36px,3.4vw,48px)] leading-none tracking-[-0.035em]">{slide.title}</h1>
              {slide.body ? <p className="max-w-[30ch] text-[14px] leading-relaxed text-paper/85 sm:text-ash">{slide.body}</p> : null}
              <Link href={slide.ctaHref} className="arrow-link inv mt-2">
                <span>{slide.ctaLabel}</span>
                <ArrowRight />
              </Link>
            </div>
          </div>

          {multi ? (
            <div
              className="flex items-center gap-2"
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') next();
                else if (e.key === 'ArrowLeft') prev();
                else return;
                e.preventDefault();
              }}
            >
              <div className="flex flex-1 items-center gap-1.5">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Show slide ${i + 1}: ${s.title}`}
                    aria-current={i === index ? 'true' : undefined}
                    className="group flex h-9 flex-1 items-center"
                  >
                    <span className="relative h-[2px] w-full overflow-hidden rounded-full bg-paper/20 transition-colors group-hover:bg-paper/35">
                      {i === index ? (
                        stopped ? (
                          <span className="absolute inset-0 rounded-full bg-paper" />
                        ) : (
                          <span
                            key={index}
                            className="hero-progress absolute inset-0 rounded-full bg-paper"
                            style={{ animationDuration: `${INTERVAL}ms`, animationPlayState: running ? 'running' : 'paused' }}
                          />
                        )
                      ) : null}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (stopped) remaining.current = INTERVAL; // the bar restarts from empty
                  setStopped(!stopped);
                }}
                aria-label={stopped ? 'Play the slideshow' : 'Pause the slideshow'}
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-paper transition-colors hover:bg-paper/10"
              >
                {stopped ? (
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
                    <path d="M4 2.5v11l9-5.5z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
                    <path d="M4 2.5h2.6v11H4zM9.4 2.5H12v11H9.4z" />
                  </svg>
                )}
              </button>
              <button type="button" onClick={prev} aria-label="Previous slide" className="flex size-9 shrink-0 items-center justify-center rounded-full text-paper transition-colors hover:bg-paper/10">
                <ArrowLeft />
              </button>
              <button type="button" onClick={next} aria-label="Next slide" className="flex size-9 shrink-0 items-center justify-center rounded-full text-paper transition-colors hover:bg-paper/10">
                <ArrowRight />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
