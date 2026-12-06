'use client';

import Image from 'next/image';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { deleteHeroSlide, moveHeroSlide, saveHeroSlide, toggleHeroSlide } from '@/actions/admin-hero';
import { ImageField } from '@/components/admin/ImageField';
import { FieldError, FormMessage } from '@/components/ui';
import type { FormState } from '@/lib/validation';

export type AdminHeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
  mobileImage: string;
  active: boolean;
};

const MAX_SLIDES = 8; // keep in step with src/actions/admin-hero.ts

const BLANK: AdminHeroSlide = { id: '', eyebrow: '', title: '', body: '', ctaLabel: 'Shop now', ctaHref: '/collections', image: '', mobileImage: '', active: true };

/** Settings ▸ Hero slides: the slideshow at the top of the home page. */
export function HeroSlidesEditor({ slides }: { slides: AdminHeroSlide[] }) {
  const [adding, setAdding] = useState(false);
  const live = slides.filter((s) => s.active).length;

  return (
    <section className="card card-pad flex flex-col gap-5" aria-labelledby="hero-slides">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="hero-slides" className="card-title">
            Hero slides
          </h2>
          <span className="text-[12px] text-graphite">
            The slideshow at the top of the home page, in this order. Each slide shows for 7 seconds. {live} of {slides.length} switched on.
          </span>
        </div>
        {!adding && slides.length < MAX_SLIDES ? (
          <button type="button" className="btn btn-secondary h-10 text-[12px]" onClick={() => setAdding(true)}>
            Add slide
          </button>
        ) : null}
      </div>

      {slides.length === 0 && !adding ? (
        <p className="rounded-card bg-bone px-5 py-6 text-[13px] text-graphite">No slides yet, so the home page shows a single hero. Add a slide to start the slideshow.</p>
      ) : null}

      {slides.length ? (
        <ol className="flex flex-col gap-4">
          {slides.map((s, i) => (
            <li key={s.id}>
              <SlideForm slide={s} position={i} total={slides.length} />
            </li>
          ))}
        </ol>
      ) : null}

      {adding ? <SlideForm slide={BLANK} position={slides.length} total={slides.length + 1} onClose={() => setAdding(false)} /> : null}
    </section>
  );
}

function SlideForm({ slide, position, total, onClose }: { slide: AdminHeroSlide; position: number; total: number; onClose?: () => void }) {
  const isNew = !slide.id;
  const [state, formAction, saving] = useActionState<FormState, FormData>(saveHeroSlide, {});
  const [, startSave] = useTransition();
  const [busy, startOther] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [image, setImage] = useState(slide.image);
  const [title, setTitle] = useState(slide.title);
  const e = state.errors ?? {};
  const fid = (k: string) => `hs-${slide.id || 'new'}-${k}`;
  const err = (k: string) => (e[k] ? { 'aria-invalid': true as const, 'aria-describedby': `${fid(k)}-error` } : {});

  useEffect(() => {
    if (isNew && state.ok) onClose?.();
  }, [isNew, state.ok, onClose]);

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-card bg-bone p-4 sm:p-5"
      aria-label={isNew ? 'New slide' : `Slide ${position + 1}: ${slide.title}`}
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        startSave(() => formAction(fd));
      }}
    >
      <input type="hidden" name="id" value={slide.id} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] font-medium">
          {isNew ? 'New slide' : `Slide ${position + 1}`}
          {!isNew && !slide.active ? <span className="chip chip-neutral ml-2">Hidden</span> : null}
        </span>
        <div className="flex flex-wrap items-center gap-1.5" aria-busy={busy}>
          <label className="mr-2 flex items-center gap-2 text-[12px] text-graphite">
            Show on the home page
            <input
              type="checkbox"
              role="switch"
              name="active"
              className="switch"
              defaultChecked={slide.active}
              disabled={busy}
              onChange={isNew ? undefined : () => startOther(() => toggleHeroSlide(slide.id))}
            />
          </label>
          {!isNew ? (
            <>
              <button type="button" className="btn btn-quiet btn-sm" disabled={busy || position === 0} onClick={() => startOther(() => moveHeroSlide(slide.id, 'up'))} aria-label={`Move slide ${position + 1} earlier`}>
                Up
              </button>
              <button type="button" className="btn btn-quiet btn-sm" disabled={busy || position >= total - 1} onClick={() => startOther(() => moveHeroSlide(slide.id, 'down'))} aria-label={`Move slide ${position + 1} later`}>
                Down
              </button>
              {confirm ? (
                <>
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => startOther(() => deleteHeroSlide(slide.id))}>
                    Delete
                  </button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirm(false)}>
                    Keep
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirm(true)} aria-label={`Delete slide ${position + 1}`}>
                  Delete
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-4">
          <div aria-hidden="true" className="relative flex aspect-[16/9] items-center overflow-hidden rounded-control bg-[radial-gradient(120%_90%_at_62%_30%,#F0EEEA_0%,#DAD6CF_100%)]">
            {image ? <Image src={image} alt="" fill sizes="(max-width: 1024px) 100vw, 420px" className="object-cover object-[70%_top]" /> : null}
            <span className="relative ml-4 max-w-[50%] text-[18px] leading-none tracking-[-0.03em] text-ink">{title || 'Title'}</span>
          </div>
          <ImageField
            name="image"
            label="Image"
            value={slide.image}
            ratio="16/9"
            help="Wide, at least 1600 px, and light: the black menu sits over the top and the words over the left half, in black, so keep both calm and pale. Model on the right."
            error={e.image}
            onChange={setImage}
          />
          <ImageField
            name="mobileImage"
            label="Phone image (optional)"
            value={slide.mobileImage}
            ratio="2/3"
            help="Tall, 2:3, at least 1000 px wide. It fills the phone screen with the words in black over the bottom, so keep the lower third and the top plain and pale, and the model in the middle. Without one, phones show the wide image above the words."
            error={e.mobileImage}
          />
        </div>

        <div className="grid grid-cols-1 content-start gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={fid('eyebrow')}>
              Label
            </label>
            <input id={fid('eyebrow')} name="eyebrow" defaultValue={slide.eyebrow} maxLength={40} placeholder="e.g. Winter 2026" className="field" {...err('eyebrow')} />
            <FieldError id={`${fid('eyebrow')}-error`} message={e.eyebrow} />
          </div>
          <div>
            <label className="label" htmlFor={fid('title')}>
              Title
            </label>
            <input id={fid('title')} name="title" defaultValue={slide.title} onChange={(ev) => setTitle(ev.target.value)} maxLength={48} className="field" {...err('title')} />
            <FieldError id={`${fid('title')}-error`} message={e.title} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={fid('body')}>
              Line under the title <span className="font-normal text-graphite">(optional)</span>
            </label>
            <input id={fid('body')} name="body" defaultValue={slide.body} maxLength={120} className="field" {...err('body')} />
            <FieldError id={`${fid('body')}-error`} message={e.body} />
          </div>
          <div>
            <label className="label" htmlFor={fid('ctaLabel')}>
              Button text
            </label>
            <input id={fid('ctaLabel')} name="ctaLabel" defaultValue={slide.ctaLabel} maxLength={32} className="field" {...err('ctaLabel')} />
            <FieldError id={`${fid('ctaLabel')}-error`} message={e.ctaLabel} />
          </div>
          <div>
            <label className="label" htmlFor={fid('ctaHref')}>
              Button link
            </label>
            <input id={fid('ctaHref')} name="ctaHref" defaultValue={slide.ctaHref} maxLength={120} placeholder="/collections/the-winter-edit" className="field" {...err('ctaHref')} />
            <FieldError id={`${fid('ctaHref')}-error`} message={e.ctaHref} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <FormMessage state={state} />
        </div>
        <div className="flex gap-2">
          {isNew ? (
            <button type="button" className="btn btn-quiet h-10 text-[12px]" onClick={onClose}>
              Cancel
            </button>
          ) : null}
          <button type="submit" disabled={saving} className="btn btn-primary h-10 text-[12px]">
            {saving ? 'Saving…' : isNew ? 'Add slide' : 'Save slide'}
          </button>
        </div>
      </div>
    </form>
  );
}
