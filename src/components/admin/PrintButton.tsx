'use client';

import { PrinterIcon } from '@/components/icons';

/** Opens the browser's print dialog for the page. Hidden on the printed page itself. */
export function PrintButton({ label = 'Print' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary h-10 text-[12px] print:hidden">
      <PrinterIcon />
      {label}
    </button>
  );
}
