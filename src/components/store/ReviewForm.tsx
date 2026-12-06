'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useActionState, useRef, useState } from 'react';
import { submitReview, type ReviewFormState } from '@/actions/engage';
import { CloseIcon, UploadIcon } from '@/components/icons';
import { FieldError, Mark } from '@/components/ui';
import { FIT_LABELS } from '@/lib/taxonomy';
import { cn } from '@/lib/utils';

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
const MAX_PHOTOS = 3;

export function ReviewForm({ productId, productName, slug, sizes }: { productId: string; productName: string; slug: string; sizes: string[] }) {
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(submitReview.bind(null, productId), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const [rating, setRating] = useState(Number(v.rating) || 0);
  const [fit, setFit] = useState(Number(v.fit) || 3);
  const [body, setBody] = useState(v.body ?? '');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploadError('');
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/upload?scope=review', { method: 'POST', body: fd });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          setUploadError(data.error ?? 'That photo couldn’t be uploaded.');
          break;
        }
        setPhotos((p) => [...p, data.url!].slice(0, MAX_PHOTOS));
      }
    } catch {
      setUploadError('That photo couldn’t be uploaded.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (state.ok) {
    return (
      <div role="status" className="flex flex-col items-start gap-5 rounded-card bg-bone p-12">
        <Mark size={40} />
        <h2 className="text-[28px] tracking-[-0.02em]">
          {state.status === 'published' ? 'Thank you — your review is live.' : 'Thank you — your review is with us.'}
        </h2>
        <p className="max-w-[48ch] text-[15px] leading-relaxed text-body">{state.message}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href={`/products/${slug}`} className="btn btn-primary h-12 px-7">
            Back to the {productName.toLowerCase()}
          </Link>
          <Link href="/shop/all" className="btn btn-secondary h-12 px-7">
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  const bodyLeft = 30 - body.trim().length;
  return (
    <form action={action} className="flex flex-col gap-9" noValidate>
      {state.message ? (
        <p role="alert" className="notice notice-error">
          {state.message}
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-3.5">
        <legend className="mb-3.5 text-[13px] font-medium">
          Overall rating <span className="font-normal text-graphite">(required)</span>
        </legend>
        <input type="hidden" name="rating" value={rating || ''} />
        <div className="flex items-center gap-5">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Overall rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} out of 5 — ${WORDS[n]}`}
                onClick={() => setRating(n)}
                className={cn('h-11 w-11 border', n <= rating ? 'border-ink bg-ink' : 'border-field bg-paper hover:border-ink')}
              />
            ))}
          </div>
          <span className={cn('text-[14px]', rating ? 'text-ink' : 'text-graphite')}>{rating ? WORDS[rating] : 'Select a rating'}</span>
        </div>
        <FieldError id="rv-rating-error" message={e.rating} />
      </fieldset>

      <fieldset>
        <legend className="mb-3.5 text-[13px] font-medium">How does it fit?</legend>
        <input type="hidden" name="fit" value={fit} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(110px,100%),1fr))] gap-1.5" role="radiogroup" aria-label="Fit">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={fit === n} onClick={() => setFit(n)} className="opt px-2 text-[12px]">
              {FIT_LABELS[n]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="rv-size" className="label text-[13px]">
            Size bought
          </label>
          <select id="rv-size" name="sizeBought" defaultValue={v.sizeBought ?? ''} className="field">
            <option value="">Prefer not to say</option>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rv-usual" className="label text-[13px]">
            Size you usually wear
          </label>
          <select id="rv-usual" name="usualSize" defaultValue={v.usualSize ?? ''} className="field">
            <option value="">Prefer not to say</option>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="rv-title" className="label text-[13px]">
          Headline
        </label>
        <input
          id="rv-title"
          name="title"
          type="text"
          maxLength={80}
          defaultValue={v.title}
          placeholder="Sum it up in a few words"
          aria-invalid={e.title ? true : undefined}
          aria-describedby={e.title ? 'rv-title-error' : undefined}
          className="field"
        />
        <FieldError id="rv-title-error" message={e.title} />
      </div>

      <div>
        <label htmlFor="rv-body" className="label text-[13px]">
          Your review
        </label>
        <textarea
          id="rv-body"
          name="body"
          rows={6}
          maxLength={2000}
          value={body}
          onChange={(ev) => setBody(ev.target.value)}
          placeholder="What did you like? How does it fit and feel after wearing it?"
          aria-invalid={e.body ? true : undefined}
          aria-describedby="rv-body-help"
          className="field"
        />
        {e.body ? (
          <FieldError id="rv-body-help" message={e.body} />
        ) : (
          <p id="rv-body-help" className="help">
            {bodyLeft > 0 ? `${bodyLeft} more characters needed` : `${body.length} / 2,000`}
          </p>
        )}
      </div>

      <div>
        <span id="rv-photos-label" className="label text-[13px]">
          Photos <span className="font-normal text-graphite">(optional)</span>
        </span>
        <div className="flex flex-wrap gap-2">
          {photos.length < MAX_PHOTOS ? (
            <label
              htmlFor="rv-photos"
              className="relative flex h-[120px] w-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-control border border-dashed border-field text-center text-[12px] text-body focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink hover:border-ink"
            >
              <UploadIcon />
              <span>{uploading ? 'Uploading…' : 'Add photos'}</span>
              <input
                ref={fileRef}
                id="rv-photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading}
                onChange={(ev) => onFiles(ev.target.files)}
                aria-describedby="rv-photos-help"
                className="absolute h-px w-px opacity-0"
              />
            </label>
          ) : null}
          {photos.map((p, i) => (
            <div key={p} className="ph relative h-[120px] w-24 rounded-xl">
              <Image src={p} alt={`Your photo ${i + 1}`} fill sizes="96px" className="object-cover" />
              <input type="hidden" name="photos" value={p} />
              <button
                type="button"
                onClick={() => setPhotos((list) => list.filter((x) => x !== p))}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute top-0 right-0 grid h-8 w-8 place-items-center bg-paper"
              >
                <CloseIcon size={10} />
              </button>
            </div>
          ))}
        </div>
        {uploadError ? (
          <p role="alert" className="error-text">
            {uploadError}
          </p>
        ) : (
          <p id="rv-photos-help" className="help">
            JPEG, PNG or WebP, up to {MAX_PHOTOS} photos, 6 MB each. Daylight shows colour best.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="rv-name" className="label text-[13px]">
            Display name
          </label>
          <input
            id="rv-name"
            name="name"
            type="text"
            maxLength={40}
            autoComplete="given-name"
            defaultValue={v.name}
            placeholder="e.g. Hannah M."
            aria-invalid={e.name ? true : undefined}
            aria-describedby="rv-name-help"
            className="field"
          />
          {e.name ? <FieldError id="rv-name-help" message={e.name} /> : <p id="rv-name-help" className="help">Shown with your review.</p>}
        </div>
        <div>
          <label htmlFor="rv-email" className="label text-[13px]">
            Email
          </label>
          <input
            id="rv-email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={v.email}
            placeholder="you@example.com"
            aria-invalid={e.email ? true : undefined}
            aria-describedby="rv-email-help"
            className="field"
          />
          {e.email ? (
            <FieldError id="rv-email-help" message={e.email} />
          ) : (
            <p id="rv-email-help" className="help">
              Never shown. Used to confirm your purchase.
            </p>
          )}
        </div>
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="rv-website">Website</label>
        <input id="rv-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="check pt-0 text-[13px] text-body">
        <input type="checkbox" name="agree" aria-invalid={e.agree ? true : undefined} />
        <span>This review is based on my own experience and follows the review guidelines.</span>
      </label>
      {e.agree ? <FieldError id="rv-agree-error" message={e.agree} /> : null}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-hairline pt-6">
        <button type="submit" disabled={pending || uploading} className="btn btn-primary btn-lg px-10 max-md:w-full">
          {pending ? 'Submitting…' : 'Submit review'}
        </button>
        <span className="text-[12px] text-graphite">Verified buyers’ reviews usually appear straight away; others after a quick check.</span>
      </div>
    </form>
  );
}
