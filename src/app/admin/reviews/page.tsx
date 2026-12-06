import type { Prisma } from '@prisma/client';
import { saveReviewRules } from '@/actions/admin-catalog';
import { ReviewsBoard } from '@/components/admin/ReviewsBoard';
import { Card, Empty, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { SearchIcon } from '@/components/icons';
import { RatingSquares } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettingsFresh } from '@/lib/settings';
import { formatWhen } from '@/lib/utils';

export const metadata = { title: 'Reviews' };

const PER_PAGE = 20;
const TABS = [
  { id: 'pending', label: 'Awaiting moderation' },
  { id: 'published', label: 'Published' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'all', label: 'All' },
] as const;

type Props = { searchParams: Promise<{ status?: string; q?: string; rating?: string; page?: string }> };

export default async function ReviewsPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.status)?.id ?? 'pending';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const rating = ['1', '2', '3', '4', '5'].includes(sp.rating ?? '') ? Number(sp.rating) : null;
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));

  const base: Prisma.ReviewWhereInput = {
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { body: { contains: q, mode: 'insensitive' } },
            { name: { contains: q, mode: 'insensitive' } },
            { product: { name: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(rating ? { rating } : {}),
  };
  const where: Prisma.ReviewWhereInput = { ...base, ...(tab !== 'all' ? { status: tab } : {}) };

  const [reviews, total, byStatus, summary, dist, settings] = await Promise.all([
    db.review.findMany({
      where,
      orderBy: { createdAt: tab === 'pending' ? 'asc' : 'desc' },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { product: { select: { id: true, name: true, slug: true } }, photos: { orderBy: { position: 'asc' } } },
    }),
    db.review.count({ where }),
    db.review.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
    db.review.aggregate({ where: { status: 'published' }, _avg: { rating: true }, _count: { _all: true } }),
    db.review.groupBy({ by: ['rating'], where: { status: 'published' }, _count: { _all: true } }),
    getSettingsFresh(),
  ]);
  const counts: Record<string, number> = {};
  for (const s of byStatus) counts[s.status] = s._count._all;
  counts.all = byStatus.reduce((n, s) => n + s._count._all, 0);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status: tab === 'pending' ? undefined : tab, q: q || undefined, rating: rating ?? undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/reviews${s ? `?${s}` : ''}`;
  };
  const publishedTotal = summary._count._all || 1;

  return (
    <>
      <PageHeader title="Reviews" note={`${(counts.pending ?? 0).toLocaleString('en-IN')} awaiting moderation · ${summary._count._all.toLocaleString('en-IN')} published`} />
      <div className="flex flex-wrap items-start gap-4">
        <section className="card min-w-0 flex-[2_1_600px]" aria-label="Review queue">
          <Tabs items={TABS.map((t) => ({ href: link({ status: t.id === 'pending' ? undefined : t.id, page: 1 }), label: t.label, count: counts[t.id] ?? 0, current: t.id === tab }))} />
          <form role="search" className="flex flex-wrap items-center gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
            {tab !== 'pending' ? <input type="hidden" name="status" value={tab} /> : null}
            <div className="relative max-w-[340px] flex-[1_1_200px] max-md:max-w-none max-md:basis-full">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
              <label htmlFor="rev-q" className="sr-only">
                Search reviews
              </label>
              <input id="rev-q" name="q" type="search" defaultValue={q} placeholder="Product, author or text" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
            </div>
            <label htmlFor="rev-rating" className="sr-only">
              Rating
            </label>
            <select id="rev-rating" name="rating" defaultValue={rating ?? ''} className="field field-sm h-10 w-[140px] text-[13px] max-md:w-auto max-md:min-w-0 max-md:flex-1">
              <option value="">Any rating</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'square' : 'squares'}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary btn-sm">
              Apply
            </button>
          </form>
          {reviews.length ? (
            <ReviewsBoard
              reviews={reviews.map((r) => ({
                id: r.id,
                productId: r.product.id,
                productName: r.product.name,
                productSlug: r.product.slug,
                rating: r.rating,
                title: r.title,
                body: r.body,
                fit: r.fit,
                sizeBought: r.sizeBought,
                name: r.name,
                email: r.email,
                verified: r.verified,
                status: r.status,
                flagReason: r.flagReason,
                helpfulYes: r.helpfulYes,
                helpfulNo: r.helpfulNo,
                reply: r.reply,
                photos: r.photos.map((p) => p.url),
                when: formatWhen(r.createdAt),
              }))}
            />
          ) : (
            <Empty>{tab === 'pending' && !q && !rating ? 'You’re all caught up. No reviews are waiting.' : 'No reviews match.'}</Empty>
          )}
          <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
        </section>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Card title="Published rating">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span className="tabular text-[34px] leading-none font-medium tracking-[-0.03em]">{(summary._avg.rating ?? 0).toFixed(1)}</span>
                <span className="flex flex-col gap-1.5">
                  <RatingSquares value={summary._avg.rating ?? 0} />
                  <span className="text-[12px] text-graphite">{summary._count._all.toLocaleString('en-IN')} reviews</span>
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = dist.find((d) => d.rating === n)?._count._all ?? 0;
                  return (
                    <li key={n} className="grid grid-cols-[14px_1fr_36px] items-center gap-3 text-[12px]">
                      <span className="tabular">{n}</span>
                      <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-mist">
                        <span className="block h-full rounded-full bg-ink" style={{ width: `${(c / publishedTotal) * 100}%` }} />
                      </span>
                      <span className="tabular text-right text-graphite">
                        {c}
                        <span className="sr-only"> reviews with {n} squares</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Card>
          <Card title="Moderation rules" note="Applied to every new review">
            <form action={saveReviewRules} className="flex flex-col gap-1">
              {(
                [
                  ['reviewAutoPublish', 'Publish 4 and 5 square reviews from verified buyers automatically', settings.reviewAutoPublish],
                  ['reviewHoldLinks', 'Hold reviews that contain links or contact details', settings.reviewHoldLinks],
                  ['reviewHoldService', 'Hold low-rated reviews about delivery or service for client care', settings.reviewHoldService],
                ] as const
              ).map(([name, label, on]) => (
                <label key={name} className="flex min-h-12 cursor-pointer items-center justify-between gap-4 border-b border-hairline py-2 text-[13px] last:border-b-0">
                  <span>{label}</span>
                  <input type="checkbox" role="switch" name={name} defaultChecked={on} className="switch" />
                </label>
              ))}
              <button type="submit" className="btn btn-secondary btn-sm mt-3 self-start">
                Save rules
              </button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
