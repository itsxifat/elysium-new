'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { setProductStatus } from '@/actions/admin-catalog';
import { Chip, ProductImage } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { PRODUCT_STATUS } from '@/lib/order-status';
import { LOW_STOCK } from '@/lib/taxonomy';

export type ProductRow = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  image: string | null;
  tone: string;
  status: string;
  category: string;
  gender: string;
  price: number;
  compareAt: number | null;
  stock: number;
  variants: number;
  soldOut: number;
  rating: number | null;
  reviews: number;
};

export function ProductsTable({ rows }: { rows: ProductRow[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const all = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const some = selected.size > 0 && !all;

  function apply(status: 'active' | 'draft' | 'archived') {
    const ids = [...selected];
    start(async () => {
      await setProductStatus(ids, status);
      setSelected(new Set());
    });
  }

  return (
    <>
      {selected.size ? (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-panel bg-faint px-6 py-2" aria-busy={pending}>
          <span className="text-[13px] font-medium">{selected.size} selected</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => apply('draft')} className="btn btn-quiet btn-sm">
              Set as draft
            </button>
            <button type="button" disabled={pending} onClick={() => apply('archived')} className="btn btn-quiet btn-sm">
              Archive
            </button>
            <button type="button" disabled={pending} onClick={() => apply('active')} className="btn btn-primary btn-sm">
              {pending ? 'Saving…' : 'Make active'}
            </button>
          </div>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th scope="col" className="w-12">
                <input
                  type="checkbox"
                  className="box"
                  aria-label="Select all products on this page"
                  checked={all}
                  ref={(el) => {
                    if (el) el.indeterminate = some;
                  }}
                  onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))}
                />
              </th>
              <th scope="col">Product</th>
              <th scope="col">Status</th>
              <th scope="col">Inventory</th>
              <th scope="col">Category</th>
              <th scope="col">Rating</th>
              <th scope="col" className="num">
                Price
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <input type="checkbox" className="box" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={() => setSelected((s) => {
                    const n = new Set(s);
                    if (n.has(p.id)) n.delete(p.id);
                    else n.add(p.id);
                    return n;
                  })} />
                </td>
                <td>
                  <span className="flex items-center gap-3.5">
                    <ProductImage src={p.image} alt="" tone={p.tone} sizes="40px" className="h-[52px] w-10 shrink-0 rounded-lg" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline hover:underline-offset-4">
                        {p.name}
                      </Link>
                      <span className="tabular text-[12px] text-graphite">{p.sku}</span>
                    </span>
                  </span>
                </td>
                <td>
                  <Chip tone={PRODUCT_STATUS[p.status]?.tone ?? 'neutral'}>{PRODUCT_STATUS[p.status]?.label ?? p.status}</Chip>
                </td>
                <td>
                  <span className="flex flex-col gap-0.5">
                    <span className={p.stock === 0 ? 'text-critical' : p.stock <= LOW_STOCK ? 'text-attention' : undefined}>
                      <span className="tabular">{p.stock}</span> in stock
                    </span>
                    <span className="text-[12px] text-graphite">
                      {p.variants} variants{p.soldOut ? ` · ${p.soldOut} sold out` : ''}
                    </span>
                  </span>
                </td>
                <td className="text-graphite">
                  {p.category}
                  <span className="capitalize"> · {p.gender}</span>
                </td>
                <td className="tabular text-graphite">{p.rating != null ? `${p.rating.toFixed(1)} · ${p.reviews}` : '—'}</td>
                <td className="num">
                  {p.compareAt ? <span className="mr-2 text-graphite line-through">{formatMoney(p.compareAt)}</span> : null}
                  {formatMoney(p.price)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
