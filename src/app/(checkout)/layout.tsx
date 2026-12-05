import Link from 'next/link';
import { ArrowLeft, LockIcon } from '@/components/icons';
import { Tracker } from '@/components/store/Tracker';
import { Logo } from '@/components/ui';

// Distraction-free layout for checkout and order confirmation.
export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="px-gutter grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-6 border-b border-hairline">
        <Link href="/bag" className="link-u inline-flex items-center gap-2.5 text-[13px] font-medium">
          <ArrowLeft />
          <span>Back to bag</span>
        </Link>
        <Link href="/" aria-label="Elysium home" className="block leading-none">
          <Logo priority />
        </Link>
        <span className="flex items-center justify-end gap-2 text-[12px] text-body">
          <LockIcon size={14} />
          <span className="hidden sm:inline">Secure checkout</span>
        </span>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Tracker />
      <footer className="px-gutter flex flex-wrap justify-between gap-4 border-t border-hairline py-8 text-[12px] text-graphite">
        <span>© {new Date().getFullYear()} Elysium</span>
        <span className="flex gap-6">
          <Link href="/help#returns" className="link-u">
            Returns
          </Link>
          <Link href="/help#privacy" className="link-u">
            Privacy
          </Link>
          <Link href="/help#contact" className="link-u">
            Need help?
          </Link>
        </span>
      </footer>
    </>
  );
}
