import type { Prisma } from '@prisma/client';
import Link from 'next/link';
import { ProductsTable } from '@/components/admin/ProductsTable';
import { Empty, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { PlusIcon, SearchIcon } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { CATEGORIES } from '@/lib/taxonomy';

export const metadata = { title: 'Products' };

const PER_PAGE = 30;
const TABS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'draft', label: 'Draft' },
  { id: 'archived', label: 'Archived' },
] as const;
const SORTS = [
  { id: 'updated', label: 'Recently updated', order: { updatedAt: 'desc' } },
  { id: 'name', label: 'Name A–Z', order: { name: 'asc' } },
  { id: 'price-desc', label: 'Price, high to low', order: { price: 'desc' } },
  { id: 'price-asc', label: 'Price, low to high', order: { price: 'asc' } },
  { id: 'newest', label: 'Newest', order: { createdAt: 'desc' } },
] as const satisfies readonly { id: string; label: string; order: Prisma.ProductOrderByWithRelationInput }[];

type Props = { searchParams: Promise<{ status?: string; q?: string; category?: string; sort?: string; page?: string }> };

export default async function ProductsPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.status)?.id ?? 'all';
  const q = (sp.q ?? '').trim().slice(0, 80);
  const category = CATEGORIES.find((c) => c.label === sp.category)?.label;
  const sort = SORTS.find((s) => s.id === sp.sort) ?? SORTS[0];
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));

  const base: Prisma.ProductWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { tags: { contains: q, mode: 'insensitive' } },
            { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } },
          ],
        }
      : {}),
    ...(category ? { category } : {}),
  };
  const where: Prisma.ProductWhereInput = { ...base, ...(tab !== 'all' ? { status: tab } : {}) };

  const [products, total, byStatus] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: sort.order,
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: {
        variants: { select: { stock: true, colourHex: true } },
        images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
      },
    }),
    db.product.count({ where }),
    db.product.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
  ]);
  const ratings = await db.review.groupBy({
    by: ['productId'],
    where: { productId: { in: products.map((p) => p.id) }, status: 'published' },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratingBy = new Map(ratings.map((r) => [r.productId, r]));

  const counts: Record<string, number> = {};
  for (const s of byStatus) counts[s.status] = s._count._all;
  counts.all = byStatus.reduce((n, s) => n + s._count._all, 0);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status: tab === 'all' ? undefined : tab, q: q || undefined, category, sort: sort.id === 'updated' ? undefined : sort.id, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/products${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title="Products"
        note={`${(counts.all ?? 0).toLocaleString('en-IN')} products · ${(counts.active ?? 0).toLocaleString('en-IN')} live on the store`}
        actions={
          <Link href="/admin/products/new" className="btn btn-primary h-10 text-[12px]">
            <PlusIcon />
            Add product
          </Link>
        }
      />
      <section className="card min-w-0" aria-label="Product list">
        <Tabs items={TABS.map((t) => ({ href: link({ status: t.id === 'all' ? undefined : t.id, page: 1 }), label: t.label, count: counts[t.id] ?? 0, current: t.id === tab }))} />
        <form role="search" className="flex flex-wrap items-end gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
          {tab !== 'all' ? <input type="hidden" name="status" value={tab} /> : null}
          <div className="relative max-w-[340px] flex-[1_1_200px] max-md:max-w-none max-md:basis-full">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="product-q" className="sr-only">
              Search products
            </label>
            <input id="product-q" name="q" type="search" defaultValue={q} placeholder="Name, SKU or tag" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </div>
          <div className="max-md:min-w-0 max-md:flex-1">
            <label htmlFor="product-cat" className="sr-only">
              Category
            </label>
            <select id="product-cat" name="category" defaultValue={category ?? ''} className="field field-sm h-10 w-[170px] text-[13px] max-md:w-full">
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="max-md:min-w-0 max-md:flex-1">
            <label htmlFor="product-sort" className="sr-only">
              Sort
            </label>
            <select id="product-sort" name="sort" defaultValue={sort.id} className="field field-sm h-10 w-[180px] text-[13px] max-md:w-full">
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">
            Apply
          </button>
          {q || category ? (
            <Link href={link({ q: undefined, category: undefined, page: 1 })} className="self-center text-[12px] underline underline-offset-4">
              Clear
            </Link>
          ) : null}
        </form>
        {products.length ? (
          <ProductsTable
            rows={products.map((p) => {
              const r = ratingBy.get(p.id);
              return {
                id: p.id,
                name: p.name,
                slug: p.slug,
                sku: p.sku,
                image: p.images[0]?.url ?? null,
                tone: p.variants[0]?.colourHex ?? '#D9D5CE',
                status: p.status,
                category: p.category,
                gender: p.gender,
                price: p.price,
                compareAt: p.compareAt,
                stock: p.variants.reduce((n, v) => n + v.stock, 0),
                variants: p.variants.length,
                soldOut: p.variants.filter((v) => v.stock === 0).length,
                rating: r?._avg.rating ?? null,
                reviews: r?._count._all ?? 0,
              };
            })}
          />
        ) : (
          <Empty>{q || category ? 'No products match these filters.' : 'No products yet. Add your first piece.'}</Empty>
        )}
        <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
      </section>
    </>
  );
}
