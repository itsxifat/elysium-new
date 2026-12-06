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
      <header className="px-gutter grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-hairline md:h-16 md:gap-6">
        {/* Phones: a plain back arrow with a full-size tap target. */}
        <Link href="/bag" aria-label="Back to bag" className="link-u inline-flex items-center gap-2.5 text-[13px] font-medium max-md:-ml-3 max-md:h-11 max-md:w-11 max-md:justify-center">
          <ArrowLeft />
          <span className="max-md:hidden">Back to bag</span>
        </Link>
        <Link href="/" aria-label="Elysium home" className="block leading-none">
          <Logo priority className="max-md:h-[19px]" />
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
      <footer className="px-gutter flex flex-wrap justify-between gap-4 border-t border-hairline py-8 pb-[max(32px,env(safe-area-inset-bottom))] text-[12px] text-graphite max-md:flex-col-reverse max-md:gap-2">
        <span>© {new Date().getFullYear()} Elysium</span>
        <span className="flex gap-6 max-md:[&>a]:inline-flex max-md:[&>a]:min-h-11 max-md:[&>a]:items-center">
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
