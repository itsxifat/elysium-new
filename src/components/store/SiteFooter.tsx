import Image from 'next/image';
import Link from 'next/link';
import { MailIcon, PhoneIcon, WhatsAppIcon } from '@/components/icons';
import { formatBdMobile, whatsappLink } from '@/lib/bd';
import { getSettings } from '@/lib/settings';
import { NewsletterForm } from './NewsletterForm';

const COLUMNS = [
  {
    label: 'Shop',
    links: [
      { href: '/shop/new', label: 'New in' },
      { href: '/shop/women', label: 'Women' },
      { href: '/shop/men', label: 'Men' },
      { href: '/collections', label: 'Collections' },
      { href: '/wishlist', label: 'Saved pieces' },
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
];

/**
 * The dark footer. Client care is never folded away: hours, WhatsApp, phone and email come from
 * Settings, and only the ones the team has filled in appear (nothing is invented). Phones get the
 * contact as two pill buttons and the link groups as rows that open on tap; wider screens show
 * everything open in columns.
 */
export async function SiteFooter() {
  const s = await getSettings();
  const phone = s.carePhone.trim();
  const wa = phone ? whatsappLink(phone) : null;
  const tel = phone.replace(/[^\d+]/g, '');
  const shownPhone = formatBdMobile(phone);
  const email = s.careEmail.trim();
  const pay = [s.codEnabled && 'Cash on delivery', s.bkashEnabled && 'bKash', s.nagadEnabled && 'Nagad', s.cardEnabled && 'Card'].filter(
    (p): p is string => !!p,
  );
  const noContact = !phone && !email;

  const payments = pay.length ? (
    <div className="flex flex-col gap-3">
      <span className="text-[12px] text-ash">Pay your way</span>
      <ul className="flex flex-wrap gap-2">
        {pay.map((p) => (
          <li key={p} className="inline-flex h-8 items-center rounded-full bg-[#1F1F1F] px-3.5 text-[12px] text-[#D6D6D6]">
            {p}
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  return (
    <footer className="dark px-gutter flex flex-col gap-12 bg-ink pt-14 pb-[max(24px,env(safe-area-inset-bottom))] text-paper md:gap-20 md:pt-20 md:pb-8">
      <div className="flex flex-wrap justify-between gap-x-20 gap-y-10 md:gap-y-14">
        <div className="flex max-w-[460px] flex-[1_1_360px] flex-col gap-10">
          <NewsletterForm />
          <div className="max-md:hidden">{payments}</div>
        </div>

        {/* Phones: client care first, as two pill buttons, then the link groups fold into rows. */}
        <div className="flex flex-[2_1_480px] flex-col gap-10 md:hidden">
          <section aria-labelledby="care-phone" className="flex flex-col gap-4 rounded-card bg-[#1A1A1A] p-5">
            <div className="flex flex-col gap-1">
              <h2 id="care-phone" className="text-[16px] tracking-[-0.01em]">
                Need a hand?
              </h2>
              <p className="text-[13px] leading-relaxed text-ash">{s.careHours}</p>
            </div>
            {wa || tel ? (
              <div className="flex gap-2">
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-inverse flex-1">
                    <WhatsAppIcon />
                    WhatsApp
                  </a>
                ) : null}
                {tel ? (
                  <a href={`tel:${tel}`} className="btn flex-1 bg-[#2A2A2A] text-paper hover:bg-[#333333]">
                    <PhoneIcon />
                    Call us
                  </a>
                ) : null}
              </div>
            ) : null}
            {email ? (
              <a href={`mailto:${email}`} className="inv flex min-h-11 items-center gap-3 self-start text-[14px] break-all">
                <MailIcon className="shrink-0" />
                {email}
              </a>
            ) : null}
            {noContact ? (
              <Link href="/help#contact" className="btn btn-inverse self-start">
                Contact client care
              </Link>
            ) : null}
          </section>

          <div>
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

          {payments}
        </div>

        <div className="hidden max-w-[760px] flex-[2_1_520px] grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-x-8 gap-y-10 md:grid">
          {COLUMNS.map((col) => (
            <nav key={col.label} aria-label={col.label} className="flex flex-col gap-3 text-[13px]">
              <span className="mb-1 text-[12px] text-ash">{col.label}</span>
              {col.links.map((l) => (
                <Link key={l.href + l.label} href={l.href} className="inv self-start">
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
          <section aria-labelledby="care-desk" className="flex flex-col gap-3 text-[13px]">
            <h2 id="care-desk" className="mb-1 text-[12px] font-normal tracking-normal text-ash">
              Contact
            </h2>
            <p className="leading-relaxed text-[#D6D6D6]">{s.careHours}</p>
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inv inline-flex items-center gap-2.5 self-start">
                <WhatsAppIcon className="shrink-0" />
                WhatsApp
              </a>
            ) : null}
            {tel ? (
              <a href={`tel:${tel}`} className="inv inline-flex items-center gap-2.5 self-start">
                <PhoneIcon className="shrink-0" />
                {shownPhone}
              </a>
            ) : null}
            {email ? (
              <a href={`mailto:${email}`} className="inv inline-flex items-center gap-2.5 self-start break-all">
                <MailIcon className="shrink-0" />
                {email}
              </a>
            ) : null}
            {noContact ? (
              <Link href="/help#contact" className="inv self-start">
                Contact client care
              </Link>
            ) : null}
          </section>
        </div>
      </div>

      <Image src="/brand/wordmark-white-xl.png" alt="Elysium" width={2400} height={489} sizes="100vw" className="block h-auto w-full max-md:w-3/4" />

      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-[12px] text-ash">
        <p className="flex flex-wrap gap-x-2 gap-y-1">
          <span>© {new Date().getFullYear()} Elysium.</span>
          <span>Delivering to all 64 districts. Prices in BDT (৳), VAT included.</span>
        </p>
        <nav aria-label="Legal" className="-ml-3 flex flex-wrap md:ml-0 md:-mr-3">
          {[
            { href: '/help#privacy', label: 'Privacy' },
            { href: '/help#terms', label: 'Terms' },
            { href: '/help#accessibility', label: 'Accessibility' },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center px-3 text-ash hover:text-paper md:min-h-8">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
