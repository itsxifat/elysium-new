'use client';

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  adjustStock,
  createPurchaseOrder,
  receivePurchaseOrder,
  saveDraftLines,
  saveReorderSettings,
  saveSupplier,
  setPurchaseOrderStatus,
  type AdjustState,
} from '@/actions/admin-inventory';
import { CloseIcon, SearchIcon } from '@/components/icons';
import { FieldError, FormMessage, Swatch } from '@/components/ui';
import { centsToInput, formatMoney, parseMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { FormState } from '@/lib/validation';

const REASONS = [
  { id: 'receive', label: 'Received', help: 'Goods in without a purchase order' },
  { id: 'count', label: 'Counted', help: 'Set the exact number on the shelf' },
  { id: 'damage', label: 'Damaged or lost', help: 'Take out of stock' },
  { id: 'adjustment', label: 'Correction', help: 'Add or remove, with a reason' },
] as const;

/** Stock level with an "Adjust" dialog. Every change is recorded in the movement ledger. */
export function StockAdjust({ variantId, stock, label, reorderPoint }: { variantId: string; stock: number; label: string; reorderPoint: number }) {
  const [state, action, pending] = useActionState<AdjustState, FormData>(adjustStock.bind(null, variantId), {});
  const [reason, setReason] = useState<(typeof REASONS)[number]['id']>('receive');
  const [round, setRound] = useState(0); // remounts the form each time it opens
  const dialog = useRef<HTMLDialogElement>(null);
  const current = state.ok && state.stock != null ? state.stock : stock;
  useEffect(() => {
    if (state.ok) dialog.current?.close();
  }, [state]);
  const e = state.errors ?? {};
  const fid = `adj-${variantId}`;
  return (
    <div className="flex items-center justify-end gap-3">
      <span className="sr-only" aria-live="polite">
        {state.ok ? state.message : ''}
      </span>
      {state.ok && state.notified ? <span className="text-[12px] text-graphite">{state.notified} notified</span> : null}
      <span className={cn('tabular min-w-[36px] text-right text-[14px] font-medium', current <= 0 ? 'text-critical' : current <= reorderPoint ? 'text-attention' : '')}>{current}</span>
      <button
        type="button"
        onClick={() => {
          setRound((r) => r + 1);
          dialog.current?.showModal();
        }}
        className="btn btn-quiet btn-sm"
      >
        Adjust<span className="sr-only">, {label}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${fid}-title`}
        onClick={(ev) => {
          if (ev.target === dialog.current) dialog.current.close();
        }}
        className="m-auto w-[min(340px,calc(100vw-32px))] rounded-card bg-paper p-0 shadow-[0_24px_64px_rgb(17_17_17/0.18)] text-left text-ink backdrop:bg-[rgba(17,17,17,0.32)]"
      >
        <form key={round} action={action} className="flex flex-col gap-3 p-5" noValidate>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`${fid}-title`} className="text-[15px] tracking-normal">
                Adjust stock
              </h2>
              <span className="text-[12px] leading-snug text-graphite">
                {label} · {current} in stock
              </span>
            </div>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="icon-btn -mt-2 -mr-2 h-8 w-8">
              <CloseIcon size={14} />
            </button>
          </div>
          <fieldset className="grid grid-cols-2 gap-1.5">
            <legend className="sr-only">Reason</legend>
            {REASONS.map((r) => (
              <label
                key={r.id}
                className={cn(
                  'flex min-h-9 cursor-pointer items-center justify-center border px-2 text-center text-[12px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                  reason === r.id ? 'border-ink bg-ink text-paper' : 'border-line hover:border-field',
                )}
              >
                <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="sr-only" />
                {r.label}
              </label>
            ))}
          </fieldset>
          <p className="text-[12px] text-graphite">{REASONS.find((r) => r.id === reason)!.help}</p>
          <div className="flex items-end gap-2">
            {reason === 'adjustment' ? (
              <div className="flex-1">
                <label className="label" htmlFor={`${fid}-dir`}>
                  Direction
                </label>
                <select id={`${fid}-dir`} name="direction" className="field field-sm text-[13px]">
                  <option value="add">Add</option>
                  <option value="remove">Remove</option>
                </select>
              </div>
            ) : null}
            <div className="flex-1">
              <label className="label" htmlFor={`${fid}-qty`}>
                {reason === 'count' ? 'Counted on the shelf' : 'Quantity'}
              </label>
              <input
                id={`${fid}-qty`}
                name="quantity"
                type="number"
                min={0}
                max={100000}
                inputMode="numeric"
                defaultValue={reason === 'count' ? current : ''}
                key={reason}
                className="field field-sm tabular text-[13px]"
                aria-invalid={e.quantity ? true : undefined}
                aria-describedby={e.quantity ? `${fid}-qty-error` : undefined}
              />
            </div>
          </div>
          <FieldError id={`${fid}-qty-error`} message={e.quantity} />
          <div>
            <label className="label" htmlFor={`${fid}-note`}>
              Note {reason === 'adjustment' ? null : <span className="font-normal text-graphite">(optional)</span>}
            </label>
            <input id={`${fid}-note`} name="note" maxLength={200} className="field field-sm text-[13px]" aria-invalid={e.note ? true : undefined} aria-describedby={e.note ? `${fid}-note-error` : undefined} />
            <FieldError id={`${fid}-note-error`} message={e.note} />
          </div>
          {state.message && !state.ok ? <p className="text-[12px] text-critical">{state.message}</p> : null}
          <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
            {pending ? 'Saving…' : 'Save to ledger'}
          </button>
        </form>
      </dialog>
    </div>
  );
}

/** Reorder point and quantity for one variant. */
export function ReorderSettings({ variantId, reorderPoint, reorderQty }: { variantId: string; reorderPoint: number; reorderQty: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveReorderSettings.bind(null, variantId), {});
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (state.ok) setDirty(false);
  }, [state]);
  return (
    <form action={action} onChange={() => setDirty(true)} className="flex items-center justify-end gap-1.5">
      <label className="sr-only" htmlFor={`rp-${variantId}`}>
        Reorder point
      </label>
      <input id={`rp-${variantId}`} name="reorderPoint" type="number" min={0} max={10000} defaultValue={reorderPoint} title="Reorder at" className="field field-sm tabular w-[60px] text-right text-[13px]" />
      <span aria-hidden="true" className="text-graphite">
        /
      </span>
      <label className="sr-only" htmlFor={`rq-${variantId}`}>
        Reorder quantity
      </label>
      <input id={`rq-${variantId}`} name="reorderQty" type="number" min={1} max={10000} defaultValue={reorderQty} title="Order quantity" className="field field-sm tabular w-[60px] text-right text-[13px]" />
      <button type="submit" disabled={!dirty || pending} className={cn('btn btn-sm w-[56px]', dirty ? 'btn-primary' : 'btn-quiet invisible')}>
        {pending ? '…' : 'Save'}
      </button>
      <span className="sr-only" aria-live="polite">
        {state.ok ? 'Saved' : state.errors ? Object.values(state.errors)[0] : ''}
      </span>
    </form>
  );
}

// ------------------------------------------------------------------ purchase orders

type VariantOption = { id: string; label: string; sku: string; colourHex: string; cost: number; supplierId: string | null; stock: number };

/** New purchase order: pick a supplier, add variants (their products are listed first), set quantities. */
export function NewPurchaseOrder({ suppliers, variants }: { suppliers: { id: string; name: string; leadTimeDays: number }[]; variants: VariantOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createPurchaseOrder, {});
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [lines, setLines] = useState<{ variantId: string; quantity: string; unitCost: string }[]>([]);
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const supplier = suppliers.find((s) => s.id === supplierId);
  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    const chosen = new Set(lines.map((l) => l.variantId));
    return variants
      .filter((v) => !chosen.has(v.id) && (!term || v.label.toLowerCase().includes(term) || v.sku.toLowerCase().includes(term)))
      .sort((a, b) => Number(b.supplierId === supplierId) - Number(a.supplierId === supplierId))
      .slice(0, 8);
  }, [q, variants, lines, supplierId]);
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (parseMoney(l.unitCost) ?? 0), 0);
  const e = state.errors ?? {};
  const expected = supplier ? new Date(Date.now() + supplier.leadTimeDays * 86_400_000 + 6 * 3_600_000).toISOString().slice(0, 10) : '';

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.map((l) => ({ variantId: l.variantId, quantity: Number(l.quantity) || 0, unitCost: parseMoney(l.unitCost) ?? 0 })))}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="po-supplier">
            Supplier
          </label>
          <select id="po-supplier" name="supplierId" value={supplierId} onChange={(ev) => setSupplierId(ev.target.value)} className="field field-sm text-[13px]" aria-invalid={e.supplierId ? true : undefined}>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <FieldError id="po-supplier-error" message={e.supplierId} />
        </div>
        <div>
          <label className="label" htmlFor="po-expected">
            Expected
          </label>
          <input id="po-expected" name="expectedAt" type="date" key={supplierId} defaultValue={expected} className="field field-sm text-[13px]" />
        </div>
        <div>
          <label className="label" htmlFor="po-note">
            Note <span className="font-normal text-graphite">(optional)</span>
          </label>
          <input id="po-note" name="note" maxLength={500} className="field field-sm text-[13px]" />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <label className="label mb-0" htmlFor="po-search">
          Add items
        </label>
        <div className="relative max-w-[420px]">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
          <input id="po-search" type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Product, colour, size or SKU" className="field field-sm h-10 pl-9 text-[13px]" />
        </div>
        {matches.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {matches.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setLines((ls) => [...ls, { variantId: v.id, quantity: '10', unitCost: centsToInput(v.cost) }])}
                  className={cn('flex min-h-9 items-center gap-2 border px-3 text-left text-[12px] hover:border-ink', v.supplierId === supplierId ? 'border-line' : 'border-dashed border-line text-graphite')}
                >
                  <Swatch hex={v.colourHex} />
                  {v.label}
                  <span className="tabular text-graphite">· {v.stock} in stock</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {lines.length ? (
        <div className="overflow-x-auto border border-panel">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="num">
                  Quantity
                </th>
                <th scope="col" className="num">
                  Unit cost (৳)
                </th>
                <th scope="col" className="num">
                  Line total
                </th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const v = byId.get(l.variantId)!;
                const set = (patch: Partial<typeof l>) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <tr key={l.variantId}>
                    <td>
                      <span className="flex items-center gap-2">
                        <Swatch hex={v.colourHex} />
                        {v.label}
                      </span>
                      <span className="tabular text-[12px] text-graphite">{v.sku}</span>
                    </td>
                    <td className="num">
                      <input aria-label={`Quantity, ${v.label}`} type="number" min={1} max={100000} value={l.quantity} onChange={(ev) => set({ quantity: ev.target.value })} className="field field-sm tabular w-[80px] text-right text-[13px]" />
                    </td>
                    <td className="num">
                      <input aria-label={`Unit cost, ${v.label}`} inputMode="decimal" value={l.unitCost} onChange={(ev) => set({ unitCost: ev.target.value })} className="field field-sm tabular w-[96px] text-right text-[13px]" />
                    </td>
                    <td className="num">{formatMoney((Number(l.quantity) || 0) * (parseMoney(l.unitCost) ?? 0))}</td>
                    <td>
                      <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remove ${v.label}`} className="icon-btn h-8 w-8">
                        <CloseIcon size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-control border border-dashed border-line px-6 py-8 text-center text-[13px] text-graphite">Search above and add the items you are ordering.</p>
      )}
      <FieldError id="po-lines-error" message={e.lines} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-5">
        <span className="text-[13px]">
          <span className="text-graphite">Order value </span>
          <span className="tabular font-medium">{formatMoney(total)}</span>
        </span>
        <button type="submit" disabled={pending || !lines.length} className="btn btn-primary">
          {pending ? 'Creating…' : 'Create draft'}
        </button>
      </div>
    </form>
  );
}

type PoLine = { id: string; label: string; sku: string; colourHex: string; quantity: number; received: number; unitCost: number };

/** A draft's lines, editable. */
export function DraftLines({ poId, lines }: { poId: string; lines: PoLine[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveDraftLines.bind(null, poId), {});
  return (
    <form action={action} className="flex flex-col">
      <div className="overflow-x-auto">
        <table className="table rtable">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="num">
                Quantity
              </th>
              <th scope="col" className="num">
                Unit cost (৳)
              </th>
              <th scope="col" className="num">
                Line total
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <Swatch hex={l.colourHex} />
                    {l.label}
                  </span>
                  <span className="tabular text-[12px] text-graphite">{l.sku}</span>
                </td>
                <td className="num" data-label="Quantity">
                  <input aria-label={`Quantity, ${l.label}`} name={`qty-${l.id}`} type="number" min={0} max={100000} defaultValue={l.quantity} className="field field-sm tabular w-[80px] text-right text-[13px] max-md:w-full max-md:text-left max-md:text-[16px]" />
                </td>
                <td className="num" data-label="Unit cost (৳)">
                  <input aria-label={`Unit cost, ${l.label}`} name={`cost-${l.id}`} inputMode="decimal" defaultValue={centsToInput(l.unitCost)} className="field field-sm tabular w-[96px] text-right text-[13px] max-md:w-full max-md:text-left max-md:text-[16px]" />
                </td>
                <td className="num" data-label="Line total">
                  <span className="max-md:flex max-md:h-9 max-md:items-center">{formatMoney(l.quantity * l.unitCost)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-panel px-6 py-3 max-md:px-[18px]">
        <span className="text-[12px] text-graphite" role="status">
          {state.message ?? 'Set a quantity to 0 to remove the line.'}
        </span>
        <button type="submit" disabled={pending} className="btn btn-secondary btn-sm">
          {pending ? 'Saving…' : 'Save draft'}
        </button>
      </div>
    </form>
  );
}

/** Receiving: enter what arrived on each line. */
export function ReceiveLines({ poId, lines }: { poId: string; lines: PoLine[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(receivePurchaseOrder.bind(null, poId), {});
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action} className="flex flex-col">
      <div className="overflow-x-auto">
        <table className="table rtable">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="num">
                Ordered
              </th>
              <th scope="col" className="num">
                Received
              </th>
              <th scope="col" className="num">
                Arrived now
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const open = l.quantity - l.received;
              return (
                <tr key={l.id}>
                  <td>
                    <span className="flex items-center gap-2">
                      <Swatch hex={l.colourHex} />
                      {l.label}
                    </span>
                    <span className="tabular text-[12px] text-graphite">{l.sku}</span>
                  </td>
                  <td className="num" data-label="Ordered">{l.quantity}</td>
                  <td className="num" data-label="Received">{l.received}</td>
                  <td className="num" data-label="Arrived now">
                    {open > 0 ? (
                      <input
                        aria-label={`Arrived now, ${l.label}`}
                        name={`recv-${l.id}`}
                        type="number"
                        min={0}
                        max={open}
                        placeholder={String(open)}
                        className="field field-sm tabular w-[80px] text-right text-[13px] max-md:w-full max-md:text-left max-md:text-[16px]"
                      />
                    ) : (
                      <span className="text-[12px] text-graphite">Complete</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-panel px-6 py-3 max-md:px-[18px]">
        <span className={cn('text-[12px]', state.ok ? 'text-positive' : state.message ? 'text-critical' : 'text-graphite')} role="status">
          {state.message ?? 'Quantities go straight into stock and the ledger.'}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => {
              for (const l of lines) {
                const input = formRef.current?.elements.namedItem(`recv-${l.id}`) as HTMLInputElement | null;
                if (input) input.value = String(l.quantity - l.received);
              }
            }}
          >
            Everything arrived
          </button>
          <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
            {pending ? 'Booking in…' : 'Book into stock'}
          </button>
        </div>
      </div>
    </form>
  );
}

export function PoStatusActions({ poId, status, outstanding = 0 }: { poId: string; status: string; outstanding?: number }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  if (!['draft', 'ordered', 'partial'].includes(status)) return null;
  const closing = status === 'partial';
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      {confirm ? (
        <span className="flex items-center gap-2 text-[12px]" role="group" aria-label={closing ? 'Confirm closing' : 'Confirm cancellation'}>
          {closing ? `Close it? The ${outstanding} ${outstanding === 1 ? 'unit' : 'units'} still due won’t be expected.` : 'Cancel this purchase order?'}
          <button
            type="button"
            disabled={pending}
            onClick={() => start(() => setPurchaseOrderStatus(poId, closing ? 'closed' : 'cancelled'))}
            className="btn btn-danger btn-sm"
          >
            {closing ? 'Yes, close' : 'Yes, cancel'}
          </button>
          <button type="button" onClick={() => setConfirm(false)} className="btn btn-quiet btn-sm">
            Keep
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="btn btn-secondary h-10 text-[12px]">
          {closing ? 'Close order' : 'Cancel order'}
        </button>
      )}
      {status === 'draft' ? (
        <button type="button" disabled={pending} onClick={() => start(() => setPurchaseOrderStatus(poId, 'ordered'))} className="btn btn-primary h-10 text-[12px]">
          {pending ? 'Saving…' : 'Mark as ordered'}
        </button>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ suppliers

type SupplierIn = { name: string; contactName: string; email: string; phone: string; address: string; leadTimeDays: number; notes: string };

export function SupplierForm({ supplierId, supplier }: { supplierId: string | null; supplier?: SupplierIn }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSupplier.bind(null, supplierId), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const f = (k: keyof SupplierIn) => v[k] ?? String(supplier?.[k] ?? '');
  const p = supplierId ?? 'new';
  const field = (k: keyof SupplierIn, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = false) => (
    <div className={span ? 'sm:col-span-2' : undefined}>
      <label className="label" htmlFor={`sp-${p}-${k}`}>
        {label}
      </label>
      <input
        id={`sp-${p}-${k}`}
        name={k}
        defaultValue={f(k)}
        className="field field-sm text-[13px]"
        aria-invalid={e[k] ? true : undefined}
        aria-describedby={e[k] ? `sp-${p}-${k}-error` : undefined}
        {...props}
      />
      <FieldError id={`sp-${p}-${k}-error`} message={e[k]} />
    </div>
  );
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {field('name', 'Supplier name', { required: true, maxLength: 120 }, true)}
        {field('contactName', 'Contact person', { maxLength: 120 })}
        {field('phone', 'Phone', { type: 'tel', maxLength: 30 })}
        {field('email', 'Email', { type: 'email', maxLength: 160 })}
        {field('leadTimeDays', 'Lead time (days)', { type: 'number', min: 1, max: 365, defaultValue: f('leadTimeDays') || '14' })}
        {field('address', 'Address', { maxLength: 300 }, true)}
        <div className="sm:col-span-2">
          <label className="label" htmlFor={`sp-${p}-notes`}>
            Notes <span className="font-normal text-graphite">(optional)</span>
          </label>
          <textarea id={`sp-${p}-notes`} name="notes" rows={2} maxLength={1000} defaultValue={f('notes')} className="field text-[13px]" placeholder="Minimum order, payment terms, fabric sources…" />
        </div>
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary btn-sm self-end">
        {pending ? 'Saving…' : supplierId ? 'Save supplier' : 'Add supplier'}
      </button>
    </form>
  );
}
