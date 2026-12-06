'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * A row of filter tabs. Wide screens: it wraps like before. Phones: one line that swipes, and
 * the current tab is scrolled into view, so "Cancelled" is never hidden off the right edge.
 */
export function TabsRail({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && el && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: el.offsetLeft - nav.offsetLeft - 16 });
  });
  return (
    <nav ref={ref} aria-label={label} className={cn('max-md:flex-nowrap max-md:overflow-x-auto max-md:overscroll-x-contain', className)}>
      {children}
    </nav>
  );
}
