'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { ArrowRight, CloseIcon } from '@/components/icons';
import { Logo } from '@/components/ui';
import { CATEGORIES } from '@/lib/taxonomy';

export function MobileMenu({ open, onClose, signedIn, saved }: { open: boolean; onClose: () => void; signedIn: boolean; saved: number }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="drawer drawer-left" aria-label="Menu" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="flex h-full flex-col">
        {/* Same row as the site header, so the close button lands where the menu button was. */}
        <div className="grid h-14 grid-cols-[1fr_auto_1fr] items-center border-b border-hairline px-2 md:h-16 md:px-3">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu">
            <CloseIcon />
          </button>
          <Logo className="max-md:h-[19px]" />
        </div>
        <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-5 py-6">
          <ul className="flex flex-col">
            {[
              { href: '/shop/new', label: 'New in' },
              { href: '/shop/women', label: 'Women' },
              { href: '/shop/men', label: 'Men' },
              { href: '/collections', label: 'Collections' },
            ].map((n) => (
              <li key={n.href}>
                <Link href={n.href} onClick={onClose} className="flex min-h-14 items-center justify-between text-[24px] tracking-[-0.02em]">
                  {n.label}
                  <ArrowRight />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-8 mb-3 text-[12px] text-graphite">Shop by category</p>
          <ul className="grid grid-cols-2 gap-x-4">
            {CATEGORIES.map((c) => (
              <li key={c.id}>
                <Link href={`/shop/all/${c.id}`} onClick={onClose} className="flex min-h-11 items-center text-[14px]">
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid grid-cols-2 gap-2 border-t border-hairline p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-[13px] font-medium">
          <Link href="/account" onClick={onClose} className="btn btn-quiet">
            {signedIn ? 'Your account' : 'Sign in'}
          </Link>
          <Link href="/wishlist" onClick={onClose} className="btn btn-quiet">
            Saved{saved ? ` (${saved})` : ''}
          </Link>
          <Link href="/help" onClick={onClose} className="btn btn-quiet col-span-2">
            Help & client care
          </Link>
        </div>
      </div>
    </dialog>
  );
}
