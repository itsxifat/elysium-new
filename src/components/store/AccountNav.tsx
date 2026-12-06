'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export function AccountNav({ saved, isAdmin }: { saved: number; isAdmin: boolean }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  // Phones: the tabs swipe sideways; bring the current one into view.
  useEffect(() => {
    const nav = ref.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && el && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: el.offsetLeft - nav.offsetLeft - 20 });
  }, [pathname]);
  const items = [
    { href: '/account', label: 'Overview', exact: true },
    { href: '/account/orders', label: 'Orders & returns' },
    { href: '/wishlist', label: 'Saved pieces', count: saved },
    { href: '/account/addresses', label: 'Addresses' },
    { href: '/account/reviews', label: 'Your reviews' },
    { href: '/account/details', label: 'Details & preferences' },
    ...(isAdmin ? [{ href: '/admin', label: 'Store admin' }] : []),
  ];
  return (
    // Wide screens: a list beside the page. Phones: one row of pill tabs that swipes, above it.
    <nav
      ref={ref}
      aria-label="Account"
      className="rail flex max-w-[240px] flex-[1_1_200px] flex-col border-t border-hairline max-md:w-[calc(100%+2*clamp(20px,2.8vw,40px))] max-md:max-w-none max-md:flex-none max-md:flex-row max-md:gap-1.5 max-md:border-t-0"
    >
      {items.map((it) => {
        const current = 'exact' in it && it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + '/');
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'flex min-h-12 items-center justify-between gap-2.5 border-b border-hairline text-[13px] max-md:h-10 max-md:min-h-0 max-md:rounded-full max-md:border-0 max-md:px-4 max-md:no-underline',
              current ? 'font-medium text-ink max-md:bg-ink max-md:text-paper' : 'link-u text-body max-md:bg-bone max-md:text-ink',
            )}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              {current ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink max-md:hidden" /> : null}
              {it.label}
            </span>
            {'count' in it && it.count ? <span className={cn('tabular', current ? 'text-graphite max-md:text-ash' : 'text-graphite')}>{it.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
