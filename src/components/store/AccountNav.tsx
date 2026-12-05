'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function AccountNav({ saved, isAdmin }: { saved: number; isAdmin: boolean }) {
  const pathname = usePathname();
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
    <nav aria-label="Account" className="flex max-w-[240px] flex-[1_1_200px] flex-col border-t border-hairline max-md:max-w-none">
      {items.map((it) => {
        const current = 'exact' in it && it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + '/');
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={current ? 'page' : undefined}
            className={cn('flex min-h-12 items-center justify-between gap-2.5 border-b border-hairline text-[13px]', current ? 'font-medium text-ink' : 'link-u text-body')}
          >
            <span className="flex items-center gap-2.5">
              {current ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink" /> : null}
              {it.label}
            </span>
            {'count' in it && it.count ? <span className="tabular text-graphite">{it.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
