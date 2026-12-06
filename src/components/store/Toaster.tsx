'use client';

import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { dismissToast, useToasts } from './session';

export function Toaster() {
  const toasts = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 pb-[max(16px,env(safe-area-inset-bottom))] md:items-end md:p-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex w-full max-w-[400px] items-center gap-4 rounded-2xl bg-ink py-3 pr-2 pl-5 text-[13px] text-paper shadow-[0_8px_24px_rgba(0,0,0,0.18)] [animation:toast-in_.2s_ease-out]"
        >
          <span className="flex-1 leading-snug">{t.message}</span>
          {t.href ? (
            <Link href={t.href} className="inv shrink-0 font-medium underline underline-offset-4" onClick={() => dismissToast(t.id)}>
              {t.hrefLabel}
            </Link>
          ) : null}
          <button type="button" onClick={() => dismissToast(t.id)} className="icon-btn h-9 w-9 text-paper" aria-label="Dismiss">
            <CloseIcon size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
