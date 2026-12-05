import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo, Mark } from '@/components/ui';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-gutter flex h-16 items-center justify-center border-b border-hairline">
        <Link href="/" aria-label="Elysium home">
          <Logo />
        </Link>
      </header>
      <main id="main" className="px-gutter flex flex-1 flex-col items-center justify-center gap-6 py-24 text-center">
        <Mark size={40} />
        <span className="text-[12px] text-graphite">Error 404</span>
        <h1 className="text-[clamp(32px,3.4vw,48px)] leading-none tracking-[-0.035em]">This page has moved on.</h1>
        <p className="max-w-[44ch] text-[15px] leading-relaxed text-graphite">
          The piece or page you’re looking for may have sold out or been archived. Try the latest arrivals instead.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href="/shop/new" className="btn btn-primary btn-lg">
            Shop new arrivals
          </Link>
          <Link href="/search" className="btn btn-secondary btn-lg">
            Search
          </Link>
        </div>
      </main>
    </div>
  );
}
