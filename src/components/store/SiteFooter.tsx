import Image from 'next/image';
import Link from 'next/link';
import { NewsletterForm } from './NewsletterForm';

const COLUMNS = [
  {
    label: 'Shop',
    links: [
      { href: '/shop/new', label: 'New in' },
      { href: '/shop/women', label: 'Women' },
      { href: '/shop/men', label: 'Men' },
      { href: '/collections', label: 'Collections' },
    ],
  },
  {
    label: 'Client care',
    links: [
      { href: '/help', label: 'Help centre' },
      { href: '/help#delivery', label: 'Delivery' },
      { href: '/help#returns', label: 'Returns & exchanges' },
      { href: '/help#sizing', label: 'Size guide' },
      { href: '/account/orders', label: 'Track an order' },
    ],
  },
  {
    label: 'Elysium',
    links: [
      { href: '/collections', label: 'The collections' },
      { href: '/wishlist', label: 'Saved pieces' },
      { href: '/help#contact', label: 'Contact us' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="dark px-gutter flex flex-col gap-12 bg-ink pt-14 pb-[max(32px,env(safe-area-inset-bottom))] text-paper md:gap-20 md:pt-20 md:pb-8">
      <div className="flex flex-wrap justify-between gap-x-20 gap-y-10 md:gap-y-14">
        <div className="max-w-[460px] flex-[1_1_360px]">
          <NewsletterForm />
        </div>
        {/* Phones: each group folds into a row that opens on tap, so the footer is a few lines,
            not a screen of links. Wider screens: the groups sit open in columns. */}
        <div className="flex-[2_1_480px] md:hidden">
          {COLUMNS.map((col) => (
            <details key={col.label} className="group border-t border-[#2E2E2E] last:border-b">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-[14px] [&::-webkit-details-marker]:hidden">
                {col.label}
                <span aria-hidden="true" className="text-[18px] leading-none font-light text-ash transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <nav aria-label={col.label} className="flex flex-col pb-4 text-[14px]">
                {col.links.map((l) => (
                  <Link key={l.href + l.label} href={l.href} className="inv flex min-h-11 items-center text-[#D6D6D6]">
                    {l.label}
                  </Link>
                ))}
              </nav>
            </details>
          ))}
        </div>
        <div className="hidden max-w-[720px] flex-[2_1_480px] grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-6 gap-y-10 md:grid">
          {COLUMNS.map((col) => (
            <nav key={col.label} aria-label={col.label} className="flex flex-col gap-3 text-[13px]">
              <span className="mb-1 text-[12px] text-ash">{col.label}</span>
              {col.links.map((l) => (
                <Link key={l.href + l.label} href={l.href} className="inv">
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
      </div>
      <Image src="/brand/wordmark-white-xl.png" alt="Elysium" width={2400} height={489} sizes="100vw" className="block h-auto w-full max-md:w-3/4" />
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 text-[12px] text-ash">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <span>© {new Date().getFullYear()} Elysium</span>
          <span className="text-paper">Delivering across Bangladesh · Prices in BDT (৳)</span>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/help#privacy" className="inv">
            Privacy
          </Link>
          <Link href="/help#terms" className="inv">
            Terms
          </Link>
          <Link href="/help#accessibility" className="inv">
            Accessibility
          </Link>
        </div>
      </div>
    </footer>
  );
}
