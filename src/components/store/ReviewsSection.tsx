'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { voteReview } from '@/actions/engage';
import { CheckIcon, ChevronDown, CloseIcon } from '@/components/icons';
import { Mark } from '@/components/ui';
import type { PublicReview, ReviewSummary } from '@/lib/catalog';
import { REVIEW_TOPICS } from '@/lib/reviews';
import { FIT_LABELS } from '@/lib/taxonomy';
import { cn, formatDate } from '@/lib/utils';

const SORTS = [
  { id: 'helpful', label: 'Most helpful' },
  { id: 'newest', label: 'Newest' },
  { id: 'highest', label: 'Highest rated' },
  { id: 'lowest', label: 'Lowest rated' },
] as const;
const STEP = 5;
const VOTES_KEY = 'el_votes';

export function ReviewsSection({ slug, summary }: { slug: string; summary: ReviewSummary }) {
  const [stars, setStars] = useState<number | null>(null);
  const [topic, setTopic] = useState<string>('All');
  const [sort, setSort] = useState<(typeof SORTS)[number]['id']>('helpful');
  const [limit, setLimit] = useState(STEP);
  const [votes, setVotes] = useState<Record<string, 'y' | 'n'>>({});
  const [counts, setCounts] = useState<Record<string, { y: number; n: number }>>({});
  const [photo, setPhoto] = useState<string | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    try {
      setVotes(JSON.parse(localStorage.getItem(VOTES_KEY) ?? '{}'));
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => setLimit(STEP), [stars, topic, sort]);

  const topics = useMemo(() => {
    const list = [{ name: 'All', count: summary.count }];
    const withPhotos = summary.reviews.filter((r) => r.photos.length).length;
    if (withPhotos) list.push({ name: 'With photos', count: withPhotos });
    for (const t of REVIEW_TOPICS) {
      const n = summary.reviews.filter((r) => t.re.test(`${r.title} ${r.body}`)).length;
      if (n >= 2) list.push({ name: t.name, count: n });
    }
    return list.slice(0, 6);
  }, [summary]);

  const filtered = useMemo(() => {
    let list = summary.reviews.filter((r) => (stars ? r.rating === stars : true));
    if (topic === 'With photos') list = list.filter((r) => r.photos.length);
    else if (topic !== 'All') {
      const re = REVIEW_TOPICS.find((t) => t.name === topic)?.re;
      if (re) list = list.filter((r) => re.test(`${r.title} ${r.body}`));
    }
    const by = {
      helpful: (a: PublicReview, b: PublicReview) => b.helpfulYes - b.helpfulNo - (a.helpfulYes - a.helpfulNo) || b.createdAt.localeCompare(a.createdAt),
      newest: (a: PublicReview, b: PublicReview) => b.createdAt.localeCompare(a.createdAt),
      highest: (a: PublicReview, b: PublicReview) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt),
      lowest: (a: PublicReview, b: PublicReview) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt),
    }[sort];
    return [...list].sort(by);
  }, [summary, stars, topic, sort]);

  function vote(r: PublicReview, helpful: boolean) {
    if (votes[r.id]) return;
    const next = { ...votes, [r.id]: helpful ? 'y' : 'n' } as Record<string, 'y' | 'n'>;
    setVotes(next);
    setCounts((c) => ({ ...c, [r.id]: { y: r.helpfulYes + (helpful ? 1 : 0), n: r.helpfulNo + (helpful ? 0 : 1) } }));
    try {
      localStorage.setItem(VOTES_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    start(async () => {
      await voteReview(r.id, helpful);
    });
  }

  const max = Math.max(1, ...summary.distribution.map((d) => d.count));
  const fitPos = summary.fitAverage != null ? ((summary.fitAverage - 1) / 4) * 100 : null;
  const shown = filtered.slice(0, limit);

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="px-gutter flex scroll-mt-24 flex-wrap items-start gap-x-20 gap-y-8 border-t border-hairline py-12 md:py-section md:gap-y-14">
      <div className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-6 md:gap-8">
        <h2 id="reviews-title" className="text-[22px] leading-[1.1] tracking-[-0.02em] md:text-[28px]">
          Reviews
        </h2>
        {summary.count ? (
          <>
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline gap-4">
                <span className="tabular text-[52px] leading-[0.9] font-normal tracking-[-0.04em] md:text-[64px]">{summary.average.toFixed(1)}</span>
                <span aria-hidden="true" className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className="relative h-3.5 w-3.5 overflow-hidden rounded-full bg-line">
                      <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${Math.max(0, Math.min(1, summary.average - i + 1)) * 100}%` }} />
                    </span>
                  ))}
                </span>
              </div>
              <span className="text-[13px] text-graphite">
                Average of {summary.count} {summary.count === 1 ? 'review' : 'reviews'}, out of 5
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              {summary.distribution.map((d) => (
                <button
                  key={d.stars}
                  type="button"
                  aria-pressed={stars === d.stars}
                  aria-label={`${d.stars} out of 5: ${d.count} reviews. ${stars === d.stars ? 'Remove filter' : 'Show only these'}`}
                  disabled={d.count === 0}
                  onClick={() => setStars(stars === d.stars ? null : d.stars)}
                  className="group grid min-h-8 grid-cols-[52px_minmax(0,1fr)_36px] items-center gap-3.5 text-left text-[12px] disabled:cursor-default disabled:opacity-60"
                >
                  <span className={stars === d.stars ? 'font-semibold' : ''}>{d.stars} of 5</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-hairline group-hover:bg-line">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${(d.count / max) * 100}%` }} />
                  </span>
                  <span className="tabular text-right text-graphite">{d.count}</span>
                </button>
              ))}
            </div>

            {fitPos != null && summary.fitCount >= 2 ? (
              <div className="flex flex-col gap-3.5 border-t border-hairline pt-7">
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium">Fit</span>
                  <span className="text-graphite">{FIT_LABELS[Math.round(summary.fitAverage!)]}</span>
                </div>
                <div role="img" aria-label={`Fit rating: ${FIT_LABELS[Math.round(summary.fitAverage!)]}, from ${summary.fitCount} reviews`} className="relative h-3">
                  <span className="absolute inset-x-0 top-[5px] h-px bg-line" />
                  {[0, 25, 50, 75, 100].map((p) => (
                    <span key={p} className="absolute top-0.5 h-[7px] w-px bg-[#B5B2AD]" style={{ left: `calc(${p}% - ${p === 100 ? 1 : 0}px)` }} />
                  ))}
                  <span className="absolute top-px -ml-[5px] h-2.5 w-2.5 rounded-full bg-ink" style={{ left: `${fitPos}%` }} />
                </div>
                <div className="flex justify-between text-[12px] text-graphite">
                  <span>Runs small</span>
                  <span>True to size</span>
                  <span>Runs large</span>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-[14px] leading-relaxed text-graphite">No reviews yet. Bought this piece? Tell others how it wears.</p>
        )}
        <Link href={`/products/${slug}/review`} className="btn btn-secondary h-12 px-7 max-md:self-stretch" rel="nofollow">
          Write a review
        </Link>
      </div>

      {summary.count ? (
        <div className="flex min-w-0 flex-[2.2_1_560px] flex-col">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-hairline pb-5 max-md:pb-3">
            {/* Phones: the topic chips are one row that swipes. */}
            <div className="rail flex flex-wrap gap-1.5 max-md:w-[calc(100%+2*clamp(20px,2.8vw,40px))] max-md:flex-nowrap max-md:gap-1.5" role="group" aria-label="Filter reviews">
              {topics.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  aria-pressed={topic === t.name}
                  onClick={() => setTopic(t.name)}
                  className="opt h-9 gap-2 px-3.5 text-[12px]"
                >
                  {t.name}
                  <span className="tabular opacity-75">{t.count}</span>
                </button>
              ))}
            </div>
            {/* Phones: the choice is shown in a span, with the real select invisibly over it (16px, so no zoom). */}
            <label className="relative inline-flex h-11 items-center gap-2 text-[13px] font-medium max-md:pr-5 max-md:has-[select:focus-visible]:outline-2 max-md:has-[select:focus-visible]:outline-ink">
              <span className="max-md:text-graphite">Sort:</span>
              <span aria-hidden="true" className="md:hidden">
                {SORTS.find((s) => s.id === sort)?.label}
              </span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="h-11 cursor-pointer appearance-none bg-transparent pr-5 font-medium max-md:absolute max-md:inset-0 max-md:h-full max-md:w-full max-md:opacity-0"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0" />
            </label>
          </div>

          {stars ? (
            <p className="flex items-center gap-3 pt-5 text-[13px]">
              Showing {stars}-out-of-5 reviews
              <button type="button" onClick={() => setStars(null)} className="link">
                Show all
              </button>
            </p>
          ) : null}

          {shown.length === 0 ? <p className="py-12 text-[14px] text-graphite">No reviews match this filter yet.</p> : null}

          {shown.map((r) => {
            const c = counts[r.id] ?? { y: r.helpfulYes, n: r.helpfulNo };
            const voted = votes[r.id];
            return (
              <article key={r.id} className="flex flex-col gap-3 border-b border-hairline py-6 md:gap-3.5 md:py-8">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <div className="flex items-center gap-3.5">
                    <span role="img" aria-label={`Rated ${r.rating} out of 5`} className="flex gap-[3px]">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <span key={i} className={cn('h-2.5 w-2.5 rounded-full', i <= r.rating ? 'bg-ink' : 'bg-line')} />
                      ))}
                    </span>
                    <h3 className="text-[15px] tracking-[-0.01em]">{r.title}</h3>
                  </div>
                  <time dateTime={r.createdAt} suppressHydrationWarning className="text-[12px] text-graphite">
                    {formatDate(r.createdAt)}
                  </time>
                </div>
                <p className="max-w-[68ch] text-[14px] leading-[1.7] whitespace-pre-line text-[#333333]">{r.body}</p>
                {r.photos.length ? (
                  <div className="flex gap-1.5">
                    {r.photos.map((p, i) => (
                      <button key={p} type="button" onClick={() => setPhoto(p)} aria-label={`View photo ${i + 1} from ${r.name}`} className="ph relative h-[90px] w-[72px] cursor-zoom-in rounded-xl">
                        <Image src={p} alt="" fill sizes="72px" className="object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-[12px] text-graphite">
                  <span className="text-[13px] font-medium text-ink">{r.name}</span>
                  {r.verified ? (
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <CheckIcon size={12} /> Verified buyer
                    </span>
                  ) : null}
                  {r.sizeBought || r.usualSize ? (
                    <span>
                      {[r.sizeBought && `Bought ${r.sizeBought}`, r.usualSize && `Usually wears ${r.usualSize}`, FIT_LABELS[r.fit]].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-4 text-[12px] text-graphite">
                  <span>Was this helpful?</span>
                  <button
                    type="button"
                    onClick={() => vote(r, true)}
                    aria-pressed={voted === 'y'}
                    disabled={!!voted}
                    className={cn('min-h-8 text-ink underline underline-offset-4 disabled:cursor-default', voted === 'y' && 'font-semibold')}
                  >
                    Yes ({c.y})
                  </button>
                  <button
                    type="button"
                    onClick={() => vote(r, false)}
                    aria-pressed={voted === 'n'}
                    disabled={!!voted}
                    className={cn('min-h-8 text-ink underline underline-offset-4 disabled:cursor-default', voted === 'n' && 'font-semibold')}
                  >
                    No ({c.n})
                  </button>
                  {voted ? <span role="status">Thanks for your feedback.</span> : null}
                </div>
                {r.reply ? (
                  <div className="mt-1 flex gap-3.5 rounded-control bg-bone px-5 py-[18px]">
                    <Mark size={20} className="shrink-0" />
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-medium">Response from Elysium Client Care</span>
                      <p className="text-[13px] leading-relaxed text-body">{r.reply}</p>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}

          {filtered.length > 0 ? (
            <div className="flex flex-col items-center gap-3.5 pt-8 md:pt-10">
              <span className="tabular text-[12px] text-graphite">
                Showing {shown.length} of {filtered.length}
              </span>
              {shown.length < filtered.length ? (
                <button type="button" onClick={() => setLimit((l) => l + STEP)} className="btn btn-secondary h-12 px-10 max-md:w-full">
                  More reviews
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {photo ? <PhotoViewer src={photo} onClose={() => setPhoto(null)} /> : null}
    </section>
  );
}

function PhotoViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="modal m-auto h-[80dvh]" aria-label="Customer photo" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="relative h-full w-full">
        <Image src={src} alt="Customer photo" fill sizes="720px" className="object-contain" />
        <button type="button" onClick={onClose} className="icon-btn absolute top-2 right-2 bg-paper" aria-label="Close photo">
          <CloseIcon />
        </button>
      </div>
    </dialog>
  );
}
