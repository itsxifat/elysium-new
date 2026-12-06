'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState, useTransition } from 'react';
import { duplicateProduct, saveProduct } from '@/actions/admin-catalog';
import { ChevronLeft, ExternalIcon, PlusIcon, TrashIcon, UploadIcon } from '@/components/icons';
import { Breadcrumbs, Chip, FieldError, FormMessage, ProductImage, Swatch } from '@/components/ui';
import { centsToInput, formatMoney, parseMoney } from '@/lib/money';
import { PRODUCT_STATUS } from '@/lib/order-status';
import { CATEGORIES, sortSizes } from '@/lib/taxonomy';
import { cn, slugify } from '@/lib/utils';
import type { FormState } from '@/lib/validation';

type VariantIn = { id: string; colour: string; colourHex: string; size: string; sku: string; stock: number };
type ImageIn = { url: string; alt: string; colour: string };
export type EditorProduct = {
  id: string;
  version: string;
  name: string;
  slug: string;
  description: string;
  details: string;
  sizeFit: string;
  composition: string;
  care: string;
  price: number;
  compareAt: number | null;
  cost: number | null;
  status: string;
  gender: string;
  category: string;
  subcategory: string;
  sku: string;
  tags: string;
  badge: string;
  seoTitle: string;
  seoDescription: string;
  collections: string[];
  supplierId: string | null;
  variants: VariantIn[];
  images: ImageIn[];
};
export type EditorStats = { unitsSold: number; revenue: number; rating: number | null; reviews: number; waiting: number };

type V = Omit<VariantIn, 'id'> & { id?: string; key: string; stockWas?: number };
type Img = ImageIn & { key: string };

const SIZE_SETS = [
  { id: 'tops', label: 'XS–XL', sizes: ['XS', 'S', 'M', 'L', 'XL'] },
  { id: 'waist', label: 'Waist 26–36', sizes: ['26', '28', '30', '32', '34', '36'] },
  { id: 'one', label: 'One size', sizes: ['One size'] },
];

let counter = 0;
const key = () => `k${Date.now().toString(36)}${(counter++).toString(36)}`;
const toV = (vs: VariantIn[]): V[] => vs.map((v) => ({ ...v, key: v.id, stockWas: v.stock }));
const toI = (is: ImageIn[]): Img[] => is.map((i) => ({ ...i, key: i.url + key() }));
const code = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

export function ProductEditor({
  product,
  collections,
  suppliers = [],
  stats,
  siteHost,
  notice,
}: {
  notice?: string;
  product?: EditorProduct;
  collections: { id: string; name: string }[];
  suppliers?: { id: string; name: string }[];
  stats?: EditorStats;
  siteHost: string;
}) {
  const uid = useId();
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveProduct.bind(null, product?.id ?? null), {});
  const [, startSubmit] = useTransition();
  const [dupPending, startDup] = useTransition();
  const e = state.errors ?? {};

  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState(product?.name ?? '');
  const [slug, setSlug] = useState(product?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [sku, setSku] = useState(product?.sku ?? '');
  const [price, setPrice] = useState(centsToInput(product?.price));
  const [cost, setCost] = useState(centsToInput(product?.cost));
  const [category, setCategory] = useState(product?.category ?? CATEGORIES[0].label);
  const [status, setStatus] = useState(product?.status ?? 'draft');
  const [seoTitle, setSeoTitle] = useState(product?.seoTitle ?? '');
  const [seoDescription, setSeoDescription] = useState(product?.seoDescription ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [variants, setVariants] = useState<V[]>(() => toV(product?.variants ?? []));
  const [images, setImages] = useState<Img[]>(() => toI(product?.images ?? []));
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState('');

  // New colour row
  const [newColour, setNewColour] = useState('');
  const [newHex, setNewHex] = useState('#111111');
  const [sizeSet, setSizeSet] = useState(() => (product?.category === 'Trousers' ? 'waist' : product?.category === 'Accessories' ? 'one' : 'tops'));
  const [variantNote, setVariantNote] = useState('');

  // When the server returns a fresh version (after saving), adopt its ids.
  const [version, setVersion] = useState(product?.version);
  if (product && product.version !== version) {
    setVersion(product.version);
    setVariants(toV(product.variants));
    setImages(toI(product.images));
  }

  useEffect(() => {
    if (state.ok) setDirty(false);
  }, [state]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const cat = CATEGORIES.find((c) => c.label === category) ?? CATEGORIES[0];
  const priceC = parseMoney(price);
  const costC = parseMoney(cost);
  const margin = priceC && costC != null && priceC > 0 ? ((priceC - costC) / priceC) * 100 : null;
  const totalStock = variants.reduce((n, v) => n + (Number(v.stock) || 0), 0);
  const colours = [...new Map(variants.map((v) => [v.colour, v.colourHex])).entries()];
  const sizes = sortSizes([...new Set(variants.map((v) => v.size))]);
  const metaTitle = seoTitle || `${name || 'Product name'} | Elysium`;
  const metaDesc = seoDescription || description.replace(/\s+/g, ' ').slice(0, 160) || 'Add a description to show a preview here.';

  function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startSubmit(() => formAction(fd));
  }

  function addColour() {
    const colour = newColour.trim();
    if (!colour) return setVariantNote('Name the colour first, for example “Ivory”.');
    if (!/^#[0-9A-Fa-f]{6}$/.test(newHex)) return setVariantNote('Use a six-digit hex value for the swatch.');
    const set = SIZE_SETS.find((s) => s.id === sizeSet)!;
    const existing = new Set(variants.map((v) => `${v.colour.toLowerCase()}|${v.size.toLowerCase()}`));
    const base = code(sku) || 'EL';
    const add = set.sizes
      .filter((s) => !existing.has(`${colour.toLowerCase()}|${s.toLowerCase()}`))
      .map((s) => ({ key: key(), colour, colourHex: newHex.toUpperCase(), size: s, sku: `${base}-${code(colour).slice(0, 3)}-${s === 'One size' ? 'OS' : code(s)}`.slice(0, 40), stock: 0 }));
    if (!add.length) return setVariantNote(`${colour} already has those sizes.`);
    setVariants((vs) => [...vs, ...add]);
    setVariantNote(`Added ${add.length} ${colour} variants. Set stock for each, then save.`);
    setNewColour('');
    setDirty(true);
  }

  function updateVariant(k: string, patch: Partial<V>) {
    setVariants((vs) => vs.map((v) => (v.key === k ? { ...v, ...patch } : v)));
    setDirty(true);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploadError('');
    for (const file of Array.from(files).slice(0, 12)) {
      if (file.size > 6 * 1024 * 1024) {
        setUploadError(`${file.name} is over 6 MB.`);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/upload?scope=admin', { method: 'POST', body: fd });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) setUploadError(data.error ?? `${file.name} couldn’t be uploaded.`);
        else {
          setImages((is) => [...is, { key: key(), url: data.url!, alt: name ? `${name}` : '', colour: '' }]);
          setDirty(true);
        }
      } catch {
        setUploadError(`${file.name} couldn’t be uploaded.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function moveImage(i: number, dir: -1 | 1) {
    setImages((is) => {
      const j = i + dir;
      if (j < 0 || j >= is.length) return is;
      const n = [...is];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });
    setDirty(true);
  }

  const fid = (k: string) => `${uid}-${k}`;
  const err = (k: string) => (e[k] ? { 'aria-invalid': true as const, 'aria-describedby': `${fid(k)}-error` } : {});

  return (
    <form onSubmit={onSubmit} onChange={() => setDirty(true)} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="variants" value={JSON.stringify(variants.map(({ key: _k, ...v }) => ({ ...v, stock: Number(v.stock) || 0, stockWas: v.stockWas ?? 0 })))} />
      <input type="hidden" name="images" value={JSON.stringify(images.map(({ key: _k, ...i }) => i))} />

      <div className="sticky top-0 z-20 max-md:top-14 -mx-[clamp(16px,2.2vw,32px)] -mt-[clamp(16px,2.2vw,32px)] flex flex-col gap-3 border-b border-panel bg-bone/95 px-[clamp(16px,2.2vw,32px)] pt-[clamp(16px,2.2vw,32px)] pb-4 backdrop-blur">
        <Breadcrumbs items={[{ label: 'Products', href: '/admin/products' }, { label: product ? product.name : 'New product' }]} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/admin/products" aria-label="Back to products" className="icon-btn -ml-3">
              <ChevronLeft />
            </Link>
            <h1 className="truncate text-[24px] leading-[1.1] tracking-[-0.02em]">{name || (product ? product.name : 'New product')}</h1>
            <Chip tone={PRODUCT_STATUS[status]?.tone ?? 'neutral'}>{PRODUCT_STATUS[status]?.label ?? status}</Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Save feedback lives in the sticky bar so it's visible wherever you are on the page. */}
            <span role="status" className={cn('text-[12px]', state.errors ? 'text-critical' : !dirty && state.ok ? 'text-positive' : 'text-graphite')}>
              {pending ? '' : state.errors ? 'Not saved. Check the highlighted fields.' : dirty ? 'Unsaved changes' : state.ok ? state.message : ''}
            </span>
            {product ? (
              <>
                <a href={`/products/${product.slug}`} target="_blank" rel="noopener" className="btn btn-quiet h-10 text-[12px]">
                  <ExternalIcon />
                  View
                </a>
                <button type="button" disabled={dupPending} onClick={() => startDup(() => duplicateProduct(product.id))} className="btn btn-quiet h-10 text-[12px]">
                  {dupPending ? 'Duplicating…' : 'Duplicate'}
                </button>
              </>
            ) : null}
            <button type="submit" disabled={pending || uploading > 0} className="btn btn-primary h-10 text-[12px]">
              {pending ? 'Saving…' : product ? 'Save' : 'Save product'}
            </button>
          </div>
        </div>
      </div>

      {notice && !state.message ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {!state.ok ? <FormMessage state={state} /> : null}

      <div className="flex flex-wrap items-start gap-4">
        {/* ---------------------------------------------------------- main column */}
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <section className="card card-pad flex flex-col gap-5" aria-label="Product">
            <div>
              <label className="label" htmlFor={fid('name')}>
                Name
              </label>
              <input
                id={fid('name')}
                name="name"
                value={name}
                onChange={(ev) => {
                  setName(ev.target.value);
                  if (!slugTouched) setSlug(slugify(ev.target.value));
                }}
                maxLength={120}
                className="field"
                {...err('name')}
              />
              <FieldError id={`${fid('name')}-error`} message={e.name} />
            </div>
            <div>
              <label className="label" htmlFor={fid('description')}>
                Description
              </label>
              <textarea
                id={fid('description')}
                name="description"
                rows={6}
                maxLength={4000}
                value={description}
                onChange={(ev) => setDescription(ev.target.value)}
                className="field"
                {...err('description')}
              />
              <FieldError id={`${fid('description')}-error`} message={e.description} />
            </div>
          </section>

          <section className="card" aria-labelledby={fid('media-t')}>
            <div className="card-head">
              <div className="flex flex-col gap-1">
                <h2 id={fid('media-t')} className="card-title">
                  Media
                </h2>
                <span className="text-[12px] text-graphite">JPEG, PNG or WebP up to 6 MB. The first image is the cover.</span>
              </div>
              <label className="btn btn-secondary btn-sm cursor-pointer">
                <UploadIcon />
                {uploading ? `Uploading ${uploading}…` : 'Upload'}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(ev) => void upload(ev.target.files).then(() => (ev.target.value = ''))} />
              </label>
            </div>
            <div className="card-pad">
              {uploadError ? (
                <p role="alert" className="notice notice-error mb-4">
                  {uploadError}
                </p>
              ) : null}
              {e.images ? <p className="error-text mb-4">{e.images}</p> : null}
              {images.length ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
                  {images.map((im, i) => (
                    <li key={im.key} className="flex flex-col gap-2">
                      <div className="relative">
                        <ProductImage src={im.url} alt={im.alt} sizes="160px" className="aspect-[4/5]" />
                        {i === 0 ? <span className="chip chip-ink absolute top-2 left-2">Cover</span> : null}
                      </div>
                      <label className="sr-only" htmlFor={`${fid('alt')}-${i}`}>
                        Alt text for image {i + 1}
                      </label>
                      <input
                        id={`${fid('alt')}-${i}`}
                        value={im.alt}
                        onChange={(ev) => setImages((is) => is.map((x) => (x.key === im.key ? { ...x, alt: ev.target.value } : x)))}
                        placeholder="Alt text"
                        maxLength={160}
                        className="field field-sm text-[12px]"
                      />
                      {colours.length > 1 ? (
                        <>
                          <label className="sr-only" htmlFor={`${fid('imc')}-${i}`}>
                            Colour shown in image {i + 1}
                          </label>
                          <select
                            id={`${fid('imc')}-${i}`}
                            value={im.colour}
                            onChange={(ev) => setImages((is) => is.map((x) => (x.key === im.key ? { ...x, colour: ev.target.value } : x)))}
                            className="field field-sm text-[12px]"
                          >
                            <option value="">All colours</option>
                            {colours.map(([c]) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </>
                      ) : null}
                      <div className="flex justify-between">
                        <span className="flex">
                          <button type="button" className="icon-btn h-9 w-9" aria-label={`Move image ${i + 1} earlier`} disabled={i === 0} onClick={() => moveImage(i, -1)}>
                            <ChevronLeft />
                          </button>
                          <button
                            type="button"
                            className="icon-btn h-9 w-9 rotate-180"
                            aria-label={`Move image ${i + 1} later`}
                            disabled={i === images.length - 1}
                            onClick={() => moveImage(i, 1)}
                          >
                            <ChevronLeft />
                          </button>
                        </span>
                        <button
                          type="button"
                          className="icon-btn h-9 w-9"
                          aria-label={`Remove image ${i + 1}`}
                          onClick={() => {
                            setImages((is) => is.filter((x) => x.key !== im.key));
                            setDirty(true);
                          }}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col items-center gap-2 border border-dashed border-line bg-faint px-6 py-10 text-center">
                  <UploadIcon />
                  <p className="text-[13px]">No images yet</p>
                  <p className="max-w-[46ch] text-[12px] text-graphite">Until photography is uploaded, the store shows a studio-tone placeholder in the garment’s colour.</p>
                </div>
              )}
            </div>
          </section>

          <section className="card" aria-labelledby={fid('var-t')}>
            <div className="card-head">
              <div className="flex flex-col gap-1">
                <h2 id={fid('var-t')} className="card-title">
                  Variants
                </h2>
                <span className="text-[12px] text-graphite">
                  {variants.length} variants · {colours.length} {colours.length === 1 ? 'colour' : 'colours'} · {sizes.join(', ') || 'no sizes'} · {totalStock} in stock
                </span>
              </div>
            </div>
            {e.variants ? (
              <p id={`${fid('variants')}-error`} className="error-text px-6 pt-4">
                {e.variants}
              </p>
            ) : null}
            {variants.length ? (
              <div className="overflow-x-auto">
                <table className="table vtable">
                  <thead>
                    <tr>
                      <th scope="col">Colour</th>
                      <th scope="col">Size</th>
                      <th scope="col">SKU</th>
                      <th scope="col" className="num">
                        Stock
                      </th>
                      <th scope="col">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, i) => (
                      <tr key={v.key}>
                        <td data-label="Colour" className="vt-colour">
                          <span className="flex items-center gap-2.5">
                            <label className="relative h-6 w-6 shrink-0 cursor-pointer" title="Change swatch">
                              <span className="sr-only">Swatch for {v.colour}</span>
                              <Swatch hex={v.colourHex} size={24} />
                              <input
                                type="color"
                                value={v.colourHex.toLowerCase()}
                                onChange={(ev) => updateVariant(v.key, { colourHex: ev.target.value.toUpperCase() })}
                                className="absolute inset-0 cursor-pointer opacity-0"
                              />
                            </label>
                            <label className="sr-only" htmlFor={`${fid('vc')}-${i}`}>
                              Colour name, variant {i + 1}
                            </label>
                            <input
                              id={`${fid('vc')}-${i}`}
                              value={v.colour}
                              maxLength={40}
                              onChange={(ev) => updateVariant(v.key, { colour: ev.target.value })}
                              className="field field-sm w-[130px] text-[13px] max-md:w-full max-md:min-w-0 max-md:flex-1"
                            />
                          </span>
                        </td>
                        <td data-label="Size" className="vt-size">
                          <label className="sr-only" htmlFor={`${fid('vs')}-${i}`}>
                            Size, variant {i + 1}
                          </label>
                          <input
                            id={`${fid('vs')}-${i}`}
                            value={v.size}
                            maxLength={20}
                            onChange={(ev) => updateVariant(v.key, { size: ev.target.value })}
                            className="field field-sm w-[84px] text-[13px] max-md:w-full"
                          />
                        </td>
                        <td data-label="SKU" className="vt-sku">
                          <label className="sr-only" htmlFor={`${fid('vk')}-${i}`}>
                            SKU, variant {i + 1}
                          </label>
                          <input
                            id={`${fid('vk')}-${i}`}
                            value={v.sku}
                            maxLength={40}
                            onChange={(ev) => updateVariant(v.key, { sku: ev.target.value.toUpperCase() })}
                            className="field field-sm tabular w-[190px] text-[12px] uppercase max-md:w-full"
                          />
                        </td>
                        <td data-label="Stock" className="num vt-stock">
                          <label className="sr-only" htmlFor={`${fid('vq')}-${i}`}>
                            Stock, {v.colour} {v.size}
                          </label>
                          <input
                            id={`${fid('vq')}-${i}`}
                            type="number"
                            min={0}
                            max={100000}
                            inputMode="numeric"
                            value={v.stock}
                            onChange={(ev) => updateVariant(v.key, { stock: Math.max(0, Math.floor(Number(ev.target.value) || 0)) })}
                            className={cn('field field-sm tabular w-[84px] text-right text-[13px] max-md:w-full', v.stock === 0 && 'text-critical')}
                          />
                        </td>
                        <td className="vt-remove w-12">
                          <button
                            type="button"
                            className="icon-btn h-9 w-9"
                            aria-label={`Remove ${v.colour} ${v.size}`}
                            onClick={() => {
                              setVariants((vs) => vs.filter((x) => x.key !== v.key));
                              setDirty(true);
                            }}
                          >
                            <TrashIcon />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <fieldset className="flex flex-col gap-3 border-t border-panel bg-faint px-6 py-5">
              <legend className="sr-only">Add a colour</legend>
              <span className="text-[13px] font-medium">Add a colour</span>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-[1_1_160px]">
                  <label className="label" htmlFor={fid('newc')}>
                    Colour name
                  </label>
                  <input
                    id={fid('newc')}
                    value={newColour}
                    onChange={(ev) => setNewColour(ev.target.value)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter') {
                        ev.preventDefault();
                        addColour();
                      }
                    }}
                    placeholder="e.g. Ivory"
                    maxLength={40}
                    className="field field-sm"
                  />
                </div>
                <div>
                  <label className="label" htmlFor={fid('newh')}>
                    Swatch
                  </label>
                  <span className="flex items-center gap-2">
                    <input type="color" aria-label="Pick swatch colour" value={newHex.toLowerCase()} onChange={(ev) => setNewHex(ev.target.value.toUpperCase())} className="h-10 w-10 cursor-pointer rounded-control border border-field bg-paper p-1" />
                    <input id={fid('newh')} value={newHex} onChange={(ev) => setNewHex(ev.target.value)} maxLength={7} className="field field-sm tabular w-[100px] uppercase" />
                  </span>
                </div>
                <div>
                  <label className="label" htmlFor={fid('sizes')}>
                    Sizes
                  </label>
                  <select id={fid('sizes')} value={sizeSet} onChange={(ev) => setSizeSet(ev.target.value)} className="field field-sm w-[150px]">
                    {SIZE_SETS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="button" onClick={addColour} className="btn btn-secondary btn-sm">
                  <PlusIcon />
                  Add variants
                </button>
              </div>
              <p className="text-[12px] text-graphite" aria-live="polite">
                {variantNote || 'Creates one variant per size with a SKU built from the product SKU.'}
              </p>
            </fieldset>
          </section>

          <section className="card card-pad flex flex-col gap-5" aria-labelledby={fid('det-t')}>
            <h2 id={fid('det-t')} className="card-title">
              Product details
            </h2>
            {(
              [
                ['details', 'Details', 'One point per line, shown as a list.', product?.details, 2000, 5],
                ['sizeFit', 'Size & fit', 'How it fits and what the model wears.', product?.sizeFit, 1000, 3],
                ['composition', 'Composition', 'e.g. 100% virgin wool. Lining: 100% cupro.', product?.composition, 500, 2],
                ['care', 'Care', 'e.g. Dry clean only.', product?.care, 500, 2],
              ] as const
            ).map(([k, label, help, value, max, rows]) => (
              <div key={k}>
                <label className="label" htmlFor={fid(k)}>
                  {label}
                </label>
                <textarea id={fid(k)} name={k} rows={rows} maxLength={max} defaultValue={value ?? ''} className="field" aria-describedby={`${fid(k)}-help`} {...err(k)} />
                <p id={`${fid(k)}-help`} className="help">
                  {help}
                </p>
                <FieldError id={`${fid(k)}-error`} message={e[k]} />
              </div>
            ))}
          </section>

          <section className="card card-pad flex flex-col gap-5" aria-labelledby={fid('seo-t')}>
            <div className="flex flex-col gap-1">
              <h2 id={fid('seo-t')} className="card-title">
                Search engine listing
              </h2>
              <span className="text-[12px] text-graphite">How this product can appear in search results.</span>
            </div>
            <div className="flex flex-col gap-1.5 border border-panel bg-faint p-5" aria-label="Search result preview">
              <span className="truncate text-[12px] text-graphite">
                {siteHost} › products › {slug || 'product-url'}
              </span>
              <span className="text-[17px] leading-[1.3] text-ink">{metaTitle.length > 62 ? `${metaTitle.slice(0, 60)}…` : metaTitle}</span>
              <span className="text-[13px] leading-[1.5] text-body">{metaDesc.length > 160 ? `${metaDesc.slice(0, 158)}…` : metaDesc}</span>
            </div>
            <div>
              <div className="flex justify-between">
                <label className="label" htmlFor={fid('seoTitle')}>
                  Page title
                </label>
                <span className={cn('tabular text-[12px]', seoTitle.length > 60 ? 'text-attention' : 'text-graphite')}>{seoTitle.length} / 70</span>
              </div>
              <input id={fid('seoTitle')} name="seoTitle" value={seoTitle} onChange={(ev) => setSeoTitle(ev.target.value)} maxLength={70} placeholder={`${name || 'Product'} | Elysium`} className="field" {...err('seoTitle')} />
              <FieldError id={`${fid('seoTitle')}-error`} message={e.seoTitle} />
            </div>
            <div>
              <div className="flex justify-between">
                <label className="label" htmlFor={fid('seoDescription')}>
                  Meta description
                </label>
                <span className={cn('tabular text-[12px]', seoDescription.length > 155 ? 'text-attention' : 'text-graphite')}>{seoDescription.length} / 170</span>
              </div>
              <textarea
                id={fid('seoDescription')}
                name="seoDescription"
                rows={3}
                value={seoDescription}
                onChange={(ev) => setSeoDescription(ev.target.value)}
                maxLength={170}
                placeholder="Defaults to the start of the description."
                className="field"
                {...err('seoDescription')}
              />
              <FieldError id={`${fid('seoDescription')}-error`} message={e.seoDescription} />
            </div>
            <div>
              <label className="label" htmlFor={fid('slug')}>
                URL handle
              </label>
              <div className="flex items-stretch">
                <span className="flex items-center rounded-l-control border border-r-0 border-field bg-faint px-3 text-[13px] whitespace-nowrap text-graphite">/products/</span>
                <input
                  id={fid('slug')}
                  name="slug"
                  value={slug}
                  onChange={(ev) => {
                    setSlug(ev.target.value.toLowerCase());
                    setSlugTouched(true);
                  }}
                  maxLength={80}
                  className="field rounded-l-none"
                  aria-describedby={`${fid('slug')}-help${e.slug ? ` ${fid('slug')}-error` : ''}`}
                  aria-invalid={e.slug ? true : undefined}
                />
              </div>
              <p id={`${fid('slug')}-help`} className="help">
                {product && slug !== product.slug ? 'Changing the URL breaks existing links to this product.' : 'Lowercase letters, numbers and dashes.'}
              </p>
              <FieldError id={`${fid('slug')}-error`} message={e.slug} />
            </div>
          </section>
        </div>

        {/* ---------------------------------------------------------- side column */}
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <section className="card card-pad flex flex-col gap-3" aria-labelledby={fid('st-t')}>
            <h2 id={fid('st-t')} className="card-title">
              Status
            </h2>
            <label className="sr-only" htmlFor={fid('status')}>
              Status
            </label>
            <select id={fid('status')} name="status" value={status} onChange={(ev) => setStatus(ev.target.value)} className="field">
              <option value="active">Active · visible on the store</option>
              <option value="draft">Draft · hidden</option>
              <option value="archived">Archived · hidden</option>
            </select>
            {status === 'active' && totalStock === 0 && variants.length ? <p className="text-[12px] text-attention">Every variant is sold out. The product shows as sold out.</p> : null}
          </section>

          {stats ? (
            <section className="card card-pad flex flex-col gap-4" aria-labelledby={fid('perf-t')}>
              <h2 id={fid('perf-t')} className="card-title">
                Performance · 90 days
              </h2>
              <dl className="grid grid-cols-2 gap-4">
                {[
                  ['Units sold', stats.unitsSold.toLocaleString('en-IN')],
                  ['Revenue', formatMoney(stats.revenue)],
                  ['Rating', stats.rating != null ? `${stats.rating.toFixed(1)} / 5` : '—'],
                  ['Reviews', String(stats.reviews)],
                ].map(([k, v]) => (
                  <div key={k} className="flex flex-col gap-1">
                    <dt className="text-[12px] text-graphite">{k}</dt>
                    <dd className="tabular text-[18px] font-medium tracking-[-0.02em]">{v}</dd>
                  </div>
                ))}
              </dl>
              {stats.waiting ? <p className="text-[12px] text-graphite">{stats.waiting} customers asked to be told when sold-out sizes return.</p> : null}
            </section>
          ) : null}

          <section className="card card-pad flex flex-col gap-4" aria-labelledby={fid('pr-t')}>
            <h2 id={fid('pr-t')} className="card-title">
              Pricing
            </h2>
            {(
              [
                ['price', 'Price', price, setPrice, undefined],
                ['compareAt', 'Compare-at price', undefined, undefined, 'Shown struck through when on sale.'],
                ['cost', 'Cost per item', cost, setCost, 'Customers won’t see this.'],
              ] as const
            ).map(([k, label, value, set, help]) => (
              <div key={k}>
                <label className="label" htmlFor={fid(k)}>
                  {label}
                </label>
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] text-graphite">
                    ৳
                  </span>
                  <input
                    id={fid(k)}
                    name={k}
                    inputMode="decimal"
                    {...(set ? { value, onChange: (ev: React.ChangeEvent<HTMLInputElement>) => set(ev.target.value) } : { defaultValue: centsToInput(product?.compareAt) })}
                    className="field tabular pl-7"
                    aria-describedby={[help ? `${fid(k)}-help` : '', e[k] ? `${fid(k)}-error` : ''].filter(Boolean).join(' ') || undefined}
                    aria-invalid={e[k] ? true : undefined}
                  />
                </div>
                {help ? (
                  <p id={`${fid(k)}-help`} className="help">
                    {help}
                  </p>
                ) : null}
                <FieldError id={`${fid(k)}-error`} message={e[k]} />
              </div>
            ))}
            <dl className="grid grid-cols-2 gap-4 border-t border-hairline pt-4">
              <div className="flex flex-col gap-1">
                <dt className="text-[12px] text-graphite">Margin</dt>
                <dd className="tabular text-[15px] font-medium">{margin != null ? `${margin.toFixed(1)}%` : '—'}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[12px] text-graphite">Profit</dt>
                <dd className="tabular text-[15px] font-medium">{priceC && costC != null ? formatMoney(priceC - costC) : '—'}</dd>
              </div>
            </dl>
          </section>

          <section className="card card-pad flex flex-col gap-4" aria-labelledby={fid('org-t')}>
            <h2 id={fid('org-t')} className="card-title">
              Organisation
            </h2>
            <div>
              <label className="label" htmlFor={fid('gender')}>
                Department
              </label>
              <select id={fid('gender')} name="gender" defaultValue={product?.gender ?? 'women'} className="field">
                <option value="women">Women</option>
                <option value="men">Men</option>
                <option value="unisex">Unisex · listed in both</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor={fid('category')}>
                Category
              </label>
              <select
                id={fid('category')}
                name="category"
                value={category}
                onChange={(ev) => {
                  setCategory(ev.target.value);
                  setSizeSet(ev.target.value === 'Trousers' ? 'waist' : ev.target.value === 'Accessories' ? 'one' : 'tops');
                }}
                className="field"
                {...err('category')}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id}>{c.label}</option>
                ))}
              </select>
              <FieldError id={`${fid('category')}-error`} message={e.category} />
            </div>
            <div>
              <label className="label" htmlFor={fid('subcategory')}>
                Type
              </label>
              <select key={cat.id} id={fid('subcategory')} name="subcategory" defaultValue={product?.category === cat.label ? product.subcategory : ''} className="field" {...err('subcategory')}>
                <option value="">None</option>
                {cat.subs.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <FieldError id={`${fid('subcategory')}-error`} message={e.subcategory} />
            </div>
            <div>
              <label className="label" htmlFor={fid('sku')}>
                Product SKU
              </label>
              <input id={fid('sku')} name="sku" value={sku} onChange={(ev) => setSku(ev.target.value.toUpperCase())} maxLength={40} className="field tabular uppercase" {...err('sku')} />
              <FieldError id={`${fid('sku')}-error`} message={e.sku} />
            </div>
            <div>
              <label className="label" htmlFor={fid('badge')}>
                Badge <span className="font-normal text-graphite">(optional)</span>
              </label>
              <input id={fid('badge')} name="badge" defaultValue={product?.badge ?? ''} maxLength={20} placeholder="e.g. New, Limited" className="field" aria-describedby={`${fid('badge')}-help`} />
              <p id={`${fid('badge')}-help`} className="help">
                Shown on the product card.
              </p>
            </div>
            <div>
              <label className="label" htmlFor={fid('tags')}>
                Tags
              </label>
              <input id={fid('tags')} name="tags" defaultValue={product?.tags ?? ''} maxLength={300} placeholder="wool, layering, winter" className="field" aria-describedby={`${fid('tags')}-help`} />
              <p id={`${fid('tags')}-help`} className="help">
                Comma separated. Used by search.
              </p>
            </div>
          </section>

          <fieldset className="card card-pad flex flex-col gap-1">
            <legend className="card-title float-left mb-2 w-full">Collections</legend>
            {collections.length ? (
              collections.map((c) => (
                <label key={c.id} className="check pt-2.5">
                  <input type="checkbox" name="collections" value={c.id} defaultChecked={product?.collections.includes(c.id)} />
                  <span>{c.name}</span>
                </label>
              ))
            ) : (
              <p className="text-[13px] text-graphite">No collections yet.</p>
            )}
          </fieldset>

          <section className="card card-pad flex flex-col gap-2">
            <label className="card-title" htmlFor={fid('supplier')}>
              Supplier
            </label>
            <select id={fid('supplier')} name="supplierId" defaultValue={product?.supplierId ?? ''} className="field" aria-describedby={`${fid('supplier')}-help`}>
              <option value="">None</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <p id={`${fid('supplier')}-help`} className="help">
              Reorder suggestions and purchase orders use this supplier’s lead time.
            </p>
          </section>
        </div>
      </div>
    </form>
  );
}
