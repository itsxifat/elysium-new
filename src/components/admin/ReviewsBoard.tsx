'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import { deleteReview, replyToReview, setReviewStatus } from '@/actions/admin-catalog';
import { Chip, RatingSquares } from '@/components/ui';
import { REVIEW_STATUS } from '@/lib/order-status';
import { FIT_LABELS } from '@/lib/taxonomy';
import type { FormState } from '@/lib/validation';

export type AdminReview = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  rating: number;
  title: string;
  body: string;
  fit: number;
  sizeBought: string;
  name: string;
  email: string;
  verified: boolean;
  status: string;
  flagReason: string;
  helpfulYes: number;
  helpfulNo: number;
  reply: string;
  photos: string[];
  when: string;
};

const TEMPLATES = [
  { label: 'Thank you', text: 'Thank you for taking the time to share this. We’re so glad it’s become part of your wardrobe.' },
  { label: 'Sizing help', text: 'Thank you for the feedback on fit. Our client care team can help with an exchange for a different size at no cost; just reply to your order email.' },
  { label: 'Sorry', text: 'We’re sorry this piece didn’t meet your expectations. Our client care team will be in touch to put things right.' },
];

export function ReviewsBoard({ reviews }: { reviews: AdminReview[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const all = reviews.length > 0 && reviews.every((r) => selected.has(r.id));

  function bulk(status: 'published' | 'hidden') {
    const ids = [...selected];
    start(async () => {
      await setReviewStatus(ids, status);
      setSelected(new Set());
    });
  }

  return (
    <>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-panel bg-faint px-6 py-2" aria-busy={pending}>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[13px]">
          <input type="checkbox" className="box" checked={all} onChange={() => setSelected(all ? new Set() : new Set(reviews.map((r) => r.id)))} />
          {selected.size ? `${selected.size} selected` : 'Select all on this page'}
        </label>
        {selected.size ? (
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => bulk('hidden')} className="btn btn-quiet btn-sm">
              Hide
            </button>
            <button type="button" disabled={pending} onClick={() => bulk('published')} className="btn btn-primary btn-sm">
              {pending ? 'Saving…' : 'Publish'}
            </button>
          </div>
        ) : null}
      </div>
      <ul>
        {reviews.map((r) => (
          <ReviewItem
            key={r.id}
            review={r}
            checked={selected.has(r.id)}
            onCheck={() =>
              setSelected((s) => {
                const n = new Set(s);
                if (n.has(r.id)) n.delete(r.id);
                else n.add(r.id);
                return n;
              })
            }
          />
        ))}
      </ul>
    </>
  );
}

function ReviewItem({ review: r, checked, onCheck }: { review: AdminReview; checked: boolean; onCheck: () => void }) {
  const [pending, start] = useTransition();
  const [replying, setReplying] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [state, action, saving] = useActionState<FormState, FormData>(replyToReview.bind(null, r.id), {});
  const [text, setText] = useState(r.reply);
  const st = REVIEW_STATUS[r.status];

  return (
    <li className="flex gap-4 border-b border-hairline px-6 py-5 last:border-b-0" aria-busy={pending}>
      <input type="checkbox" className="box mt-0.5" aria-label={`Select review “${r.title}”`} checked={checked} onChange={onCheck} />
      <article className="flex min-w-0 flex-1 flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex flex-wrap items-center gap-3">
            <RatingSquares value={r.rating} />
            <Chip tone={st?.tone ?? 'neutral'}>{st?.label ?? r.status}</Chip>
            {r.verified ? <Chip tone="outline">Verified buyer</Chip> : null}
            {r.flagReason ? <Chip tone="critical">Held · {r.flagReason}</Chip> : null}
          </span>
          <span className="text-[12px] text-graphite">{r.when}</span>
        </header>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[15px] font-medium tracking-normal">{r.title}</h3>
          <p className="max-w-[75ch] text-[13px] leading-[1.6] whitespace-pre-line text-body">{r.body}</p>
        </div>
        {r.photos.length ? (
          <ul className="flex flex-wrap gap-2" aria-label="Photos">
            {r.photos.map((p, i) => (
              <li key={p}>
                <a href={p} target="_blank" rel="noopener" className="block h-16 w-14 bg-mist bg-cover bg-center" style={{ backgroundImage: `url(${p})` }}>
                  <span className="sr-only">Open photo {i + 1}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-graphite">
          <span>
            <span className="text-ink">{r.name}</span> · {r.email}
          </span>
          <Link href={`/admin/products/${r.productId}`} className="underline underline-offset-4 hover:text-ink">
            {r.productName}
          </Link>
          {r.sizeBought ? <span>Size {r.sizeBought}</span> : null}
          <span>{FIT_LABELS[r.fit] ?? ''}</span>
          <span className="tabular">
            {r.helpfulYes} found helpful · {r.helpfulNo} not
          </span>
        </p>
        {r.reply && !replying ? (
          <div className="flex flex-col gap-1 rounded-control bg-bone px-4 py-3">
            <span className="text-[12px] font-medium">Reply from Elysium</span>
            <p className="text-[13px] leading-[1.55]">{r.reply}</p>
          </div>
        ) : null}
        {replying ? (
          <form action={action} className="flex flex-col gap-3 bg-faint p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-graphite">Templates:</span>
              {TEMPLATES.map((t) => (
                <button key={t.label} type="button" onClick={() => setText(t.text)} className="btn btn-quiet h-8 px-3 text-[12px]">
                  {t.label}
                </button>
              ))}
            </div>
            <label htmlFor={`reply-${r.id}`} className="sr-only">
              Public reply
            </label>
            <textarea id={`reply-${r.id}`} name="reply" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} className="field text-[13px]" placeholder="Your reply is shown publicly under the review." />
            {state.message ? (
              <p role="status" className="text-[12px] text-positive">
                {state.message}
              </p>
            ) : null}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                {saving ? 'Saving…' : text.trim() ? 'Publish reply' : 'Remove reply'}
              </button>
              <button type="button" onClick={() => setReplying(false)} className="btn btn-quiet btn-sm">
                Done
              </button>
            </div>
          </form>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {r.status !== 'published' ? (
            <button type="button" disabled={pending} onClick={() => start(() => setReviewStatus([r.id], 'published'))} className="btn btn-primary btn-sm">
              Publish
            </button>
          ) : null}
          {r.status !== 'hidden' ? (
            <button type="button" disabled={pending} onClick={() => start(() => setReviewStatus([r.id], 'hidden'))} className="btn btn-secondary btn-sm">
              Hide
            </button>
          ) : null}
          {!replying ? (
            <button type="button" onClick={() => setReplying(true)} className="btn btn-quiet btn-sm">
              {r.reply ? 'Edit reply' : 'Reply'}
            </button>
          ) : null}
          {confirmDelete ? (
            <span className="flex items-center gap-2 text-[12px]">
              Delete permanently?
              <button type="button" disabled={pending} onClick={() => start(() => deleteReview(r.id))} className="btn btn-danger btn-sm">
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="btn btn-quiet btn-sm">
                Keep
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="btn btn-quiet btn-sm text-critical">
              Delete
            </button>
          )}
        </div>
      </article>
    </li>
  );
}
