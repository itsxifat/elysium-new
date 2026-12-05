'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { HeartIcon, MenuIcon, SearchIcon } from '@/components/icons';
import { Logo } from '@/components/ui';
import { cn } from '@/lib/utils';
import { HERO_TONE_EVENT } from './hero-tone';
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
  const [heroDark, setHeroDark] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // The home page slider says whether the slide behind the see-through header is dark.
  useEffect(() => {
    setHeroDark(document.documentElement.dataset.heroTone === 'dark');
    const onTone = (e: Event) => setHeroDark((e as CustomEvent<string>).detail === 'dark');
    window.addEventListener(HERO_TONE_EVENT, onTone);
    return () => window.removeEventListener(HERO_TONE_EVENT, onTone);
  }, []);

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
  const inverted = transparent && heroDark; // over a dark hero slide: white text and logo
  const bag = session?.bag ?? 0;
  const saved = session?.wishlist.length ?? 0;
  const isCurrent = (href: string) => pathname === href || (href !== '/' && pathname.startsWith(href + '/'));

  return (
    <>
      <header
        ref={headerRef}
        className={cn(
          'z-40 transition-[background-color,box-shadow,color] duration-200',
          overlay ? 'fixed inset-x-0 top-0' : 'sticky top-0',
          transparent ? 'bg-transparent' : 'bg-paper',
          inverted && 'text-paper',
          !transparent && (scrolled || searchOpen) && 'shadow-[0_1px_0_rgb(17_17_17/0.04),0_10px_28px_-14px_rgb(17_17_17/0.16)]',
        )}
      >
        {announcement ? (
          <p className="px-gutter flex min-h-9 items-center justify-center bg-ink py-2 text-center text-[12px] text-paper">{announcement}</p>
        ) : null}
        <div className="px-gutter grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-6">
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
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="-ml-1 flex h-11 items-center gap-2.5 px-1 md:hidden"
            >
              <MenuIcon />
              <span>Menu</span>
            </button>
          </nav>

          <Link href="/" aria-label="Elysium home" className="block leading-none">
            <Logo priority tone={inverted ? 'white' : 'black'} />
          </Link>

          <div className="flex items-center justify-end gap-1 text-[13px] font-medium md:gap-6">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-expanded={searchOpen}
              aria-controls="site-search"
              className="link-u inline-flex h-11 items-center gap-2 px-2 md:px-0"
            >
              <SearchIcon size={15} />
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
              className="link-u inline-flex h-11 items-center tabular pl-2 md:pl-0"
              aria-label={session ? `Bag, ${bag} ${bag === 1 ? 'item' : 'items'}` : 'Bag'}
            >
              Bag
              {/* The count stays blank until the session loads, so it never flashes a wrong 0. */}
              <span className="inline-block min-w-[2.2ch] pl-1 text-left">{session ? `(${bag})` : ''}</span>
            </Link>
          </div>
        </div>
        {searchOpen ? <SearchPanel onClose={() => setSearchOpen(false)} /> : null}
      </header>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} signedIn={!!session?.user} saved={saved} />
    </>
  );
}
