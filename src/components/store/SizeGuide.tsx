'use client';

import { useEffect, useRef, useState } from 'react';
import { CloseIcon } from '@/components/icons';
import { cn } from '@/lib/utils';

const TOPS = {
  head: ['Size', 'Chest', 'Waist', 'Hip'],
  rows: [
    ['XS', [82, 86], [66, 70], [88, 92]],
    ['S', [86, 92], [70, 76], [92, 98]],
    ['M', [92, 98], [76, 82], [98, 104]],
    ['L', [98, 104], [82, 88], [104, 110]],
    ['XL', [104, 112], [88, 96], [110, 118]],
    ['XXL', [112, 120], [96, 104], [118, 126]],
  ] as [string, number[], number[], number[]][],
};
const BOTTOMS = {
  head: ['Size', 'Waist', 'Hip', 'Inseam'],
  rows: [
    ['26', [66, 68], [90, 92], [78, 78]],
    ['28', [71, 73], [95, 97], [79, 79]],
    ['30', [76, 78], [100, 102], [80, 80]],
    ['32', [81, 83], [105, 107], [81, 81]],
    ['34', [86, 88], [110, 112], [82, 82]],
    ['36', [91, 93], [115, 117], [83, 83]],
  ] as [string, number[], number[], number[]][],
};

export function SizeGuide({ category }: { category: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');
  const [open, setOpen] = useState(false);
  const table = category === 'trousers' ? BOTTOMS : TOPS;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const fmt = ([a, b]: number[]) => {
    const conv = (n: number) => (unit === 'cm' ? String(n) : (n / 2.54).toFixed(1));
    return a === b ? conv(a!) : `${conv(a!)}–${conv(b!)}`;
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-8 items-center text-[13px] underline decoration-1 underline-offset-4">
        Size guide
      </button>
      {/* A centred window on wide screens; on phones a sheet that rises from the bottom, in reach of the thumb. */}
      <dialog ref={ref} className="modal sheet md:m-auto" aria-labelledby="size-guide-title" onClose={() => setOpen(false)} onClick={(e) => e.target === ref.current && setOpen(false)}>
        <div className="flex items-center justify-between border-b border-hairline px-6 py-4 max-md:px-5 max-md:py-2.5">
          <h2 id="size-guide-title" className="text-[18px]">
            Size guide
          </h2>
          <button type="button" className="icon-btn -mr-3" onClick={() => setOpen(false)} aria-label="Close size guide">
            <CloseIcon />
          </button>
        </div>
        <div className="flex flex-col gap-6 overflow-y-auto overscroll-contain p-6 max-md:gap-5 max-md:p-5">
          <div className="flex items-center justify-between gap-4">
            <p className="text-[13px] text-graphite">Body measurements. If you’re between sizes, size up for a relaxed fit.</p>
            <div role="group" aria-label="Units" className="flex shrink-0">
              {(['cm', 'in'] as const).map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className="opt h-9 min-w-12 text-[12px]">
                  {u}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line text-left">
                  {table.head.map((h) => (
                    <th key={h} scope="col" className="py-3 pr-4 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map(([size, a, b, c]) => (
                  <tr key={size} className="border-b border-hairline">
                    <th scope="row" className="py-3 pr-4 text-left font-medium">
                      {size}
                    </th>
                    {[a, b, c].map((v, i) => (
                      <td key={i} className={cn('tabular py-3 pr-4 text-body')}>
                        {fmt(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="notice">
            <p className="font-medium">How to measure</p>
            <p className="mt-1 text-graphite">
              Chest: around the fullest part, under the arms. Waist: around your natural waistline. Hip: around the fullest part of the hips. Inseam: from crotch to ankle.
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
