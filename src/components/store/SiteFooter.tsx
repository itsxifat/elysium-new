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
    <footer className="dark px-gutter flex flex-col gap-20 bg-ink pt-20 pb-8 text-paper">
      <div className="flex flex-wrap justify-between gap-x-20 gap-y-14">
        <div className="max-w-[460px] flex-[1_1_360px]">
          <NewsletterForm />
        </div>
        <div className="grid max-w-[720px] flex-[2_1_480px] grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-6 gap-y-10">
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
      <Image src="/brand/wordmark-white-xl.png" alt="Elysium" width={2400} height={489} sizes="100vw" className="block h-auto w-full" />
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
