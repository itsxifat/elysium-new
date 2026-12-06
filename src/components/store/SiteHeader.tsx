'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BagIcon, HeartIcon, MenuIcon, SearchIcon } from '@/components/icons';
import { Logo } from '@/components/ui';
import { cn } from '@/lib/utils';
import { MobileMenu } from './MobileMenu';
import { SearchPanel } from './SearchPanel';
import { refreshSession, useSession } from './session';

export const NAV = [
  { href: '/shop/new', label: 'New in' },
  { href: '/shop/women', label: 'Women' },
  { href: '/shop/men', label: 'Men' },
  { href: '/collections', label: 'Collections' },
];

export function SiteHeader({ announcement = '' }: { announcement?: string }) {
  const pathname = usePathname();
  const overlay = pathname === '/';
  const session = useSession();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Publish the header's height so sticky toolbars can sit directly beneath it.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [overlay]);

  const firstPath = useRef(true);
  useEffect(() => {
    setSearchOpen(false);
    setMenuOpen(false);
    // Signing in/out, checking out and editing the bag all land on these routes.
    if (!firstPath.current && /^\/($|account|order|bag|wishlist)/.test(pathname)) void refreshSession();
    firstPath.current = false;
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const transparent = overlay && !scrolled && !searchOpen;
  const bag = session?.bag ?? 0;
  const saved = session?.wishlist.length ?? 0;
  const isCurrent = (href: string) => pathname === href || (href !== '/' && pathname.startsWith(href + '/'));

  return (
    <>
      <header
        ref={headerRef}
        className={cn(
          'z-40 transition-[background-color,box-shadow] duration-200',
          overlay ? 'fixed inset-x-0 top-0' : 'sticky top-0',
          transparent ? 'bg-transparent' : 'bg-paper',
          !transparent && (scrolled || searchOpen) && 'shadow-[0_1px_0_rgb(17_17_17/0.04),0_10px_28px_-14px_rgb(17_17_17/0.16)]',
        )}
      >
        {announcement ? <Announcement text={announcement} /> : null}
        <div className="grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 md:px-gutter md:h-16 md:gap-6">
          <nav aria-label="Primary" className="flex items-center gap-7 text-[13px] font-medium">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isCurrent(n.href) ? 'page' : undefined}
                className="link-u hidden md:inline"
              >
                {n.label}
              </Link>
            ))}
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} className="icon-btn md:hidden">
              <MenuIcon />
            </button>
          </nav>

          <Link href="/" aria-label="Elysium home" className="block leading-none">
            <Logo priority className="max-md:h-[19px]" />
          </Link>

          <div className="flex items-center justify-end text-[13px] font-medium md:gap-6">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-expanded={searchOpen}
              aria-controls="site-search"
              className="icon-btn link-u md:inline-flex md:h-11 md:w-auto md:items-center md:gap-2 md:rounded-none md:hover:bg-transparent"
            >
              <SearchIcon size={17} className="md:size-[15px]" />
              <span className="hidden md:inline">Search</span>
              <span className="sr-only md:hidden">Search</span>
            </button>
            <Link href="/account" className="link-u hidden md:inline">
              {session?.user ? `Hi, ${session.user.name}` : 'Account'}
            </Link>
            <Link
              href="/wishlist"
              className="relative hidden h-11 w-11 place-items-center md:grid md:w-auto"
              aria-label={saved ? `Saved pieces (${saved})` : 'Saved pieces'}
            >
              <HeartIcon size={17} filled={saved > 0} />
            </Link>
            <Link
              href="/bag"
              className="link-u relative inline-flex h-11 items-center tabular max-md:w-11 max-md:justify-center"
              aria-label={session ? `Bag, ${bag} ${bag === 1 ? 'item' : 'items'}` : 'Bag'}
            >
              {/* Phones: a bag icon with a small count; wider screens: "Bag (2)". The count stays
                  blank until the session loads, so it never flashes a wrong 0. */}
              <BagIcon className="md:hidden" />
              {bag > 0 ? (
                <span className="absolute top-1.5 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-[10px] leading-none text-paper md:hidden">
                  {bag}
                </span>
              ) : null}
              <span className="hidden md:inline">Bag</span>
              <span className="hidden min-w-[2.2ch] pl-1 text-left md:inline-block">{session ? `(${bag})` : ''}</span>
            </Link>
          </div>
        </div>
        {searchOpen ? <SearchPanel onClose={() => setSearchOpen(false)} /> : null}
      </header>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} signedIn={!!session?.user} saved={saved} />
    </>
  );
}

/**
 * The announcement bar. Wide screens show it whole; phones show one part at a time ("Free delivery
 * ..." then "Cash on delivery ..."), splitting on " · ", so it stays on one quiet line.
 * With reduced motion, phones show it whole and wrapped instead of cycling.
 */
function Announcement({ text }: { text: string }) {
  const parts = text.split(/\s+·\s+/).filter(Boolean);
  const [i, setI] = useState(0);
  // Phones show one message at a time on one line: in turn, or only the first for people who ask
  // for reduced motion. The whole text is always there for screen readers.
  const [mode, setMode] = useState<'all' | 'cycle' | 'first'>('all');
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 760px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMode(parts.length < 2 || !phone.matches ? 'all' : still.matches ? 'first' : 'cycle');
    update();
    phone.addEventListener('change', update);
    still.addEventListener('change', update);
    return () => {
      phone.removeEventListener('change', update);
      still.removeEventListener('change', update);
    };
  }, [parts.length]);
  useEffect(() => {
    if (mode !== 'cycle') return;
    const t = window.setInterval(() => setI((n) => (n + 1) % parts.length), 4000);
    return () => window.clearInterval(t);
  }, [mode, parts.length]);

  return (
    <p className="px-gutter flex min-h-8 items-center justify-center bg-ink py-1.5 text-center text-[11.5px] text-paper md:min-h-9 md:py-2 md:text-[12px]">
      {mode === 'all' ? (
        text
      ) : (
        <>
          <span key={mode === 'cycle' ? i : 0} className={cn('truncate', mode === 'cycle' && 'animate-[toast-in_0.4s_ease-out]')} aria-hidden="true">
            {parts[mode === 'cycle' ? i : 0]}
          </span>
          <span className="sr-only">{text}</span>
        </>
      )}
    </p>
  );
}
