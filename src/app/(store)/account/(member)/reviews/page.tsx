import Link from 'next/link';
import { Chip, RatingSquares } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { REVIEW_STATUS } from '@/lib/order-status';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Your reviews' };

export default async function YourReviewsPage() {
  const user = await requireUser('/account/reviews');
  const reviews = await db.review.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    include: { product: { select: { name: true, slug: true } } },
    take: 100,
  });
  return (
    <section aria-labelledby="rv-title" className="flex flex-col gap-6">
      <h1 id="rv-title" className="text-[22px] tracking-[-0.02em]">
        Your reviews
      </h1>
      {reviews.length ? (
        <ul className="border-t border-hairline">
          {reviews.map((r) => {
            const s = REVIEW_STATUS[r.status] ?? { label: r.status, tone: 'neutral' as const };
            return (
              <li key={r.id} className="flex flex-col gap-3 border-b border-hairline py-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link href={`/products/${r.product.slug}`} className="link-u text-[14px] font-medium">
                    {r.product.name}
                  </Link>
                  <Chip tone={r.status === 'hidden' ? 'outline' : s.tone}>{r.status === 'pending' ? 'Being checked' : r.status === 'hidden' ? 'Not published' : s.label}</Chip>
                </div>
                <div className="flex items-center gap-3">
                  <RatingSquares value={r.rating} />
                  <span className="text-[14px] font-medium">{r.title}</span>
                </div>
                <p className="max-w-[68ch] text-[13px] leading-relaxed text-body">{r.body}</p>
                <span className="text-[12px] text-graphite">{formatDate(r.createdAt)}</span>
                {r.reply ? (
                  <p className="rounded-control bg-bone px-4 py-3 text-[13px] text-body">
                    <span className="font-medium text-ink">Elysium replied: </span>
                    {r.reply}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-card bg-bone p-6 md:p-8">
          <p className="text-[15px]">You haven’t written any reviews yet.</p>
          <p className="text-[13px] text-graphite">Find a delivered order and choose “Write a review” next to any piece.</p>
        </div>
      )}
    </section>
  );
}
