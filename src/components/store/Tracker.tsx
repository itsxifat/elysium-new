'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/lib/track';

/** Counts one page view per route change, and a checkout start on /checkout. Cookieless. */
export function Tracker() {
  const pathname = usePathname();
  useEffect(() => {
    track('pv');
    if (pathname === '/checkout') track('checkout');
  }, [pathname]);
  return null;
}
