import type { Metadata } from 'next';
import Link from 'next/link';
import { ChatIcon, MailIcon, PhoneIcon, ReturnIcon, RulerIcon, TruckIcon, WhatsAppIcon } from '@/components/icons';
import { whatsappLink } from '@/lib/bd';
import { formatMoney } from '@/lib/money';
import { getSettings } from '@/lib/settings';
import { jsonLd } from '@/lib/utils';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Help & client care',
  description: 'Delivery across Bangladesh, cash on delivery, bKash and Nagad, exchanges, sizing and how to reach Elysium client care.',
  alternates: { canonical: '/help' },
};

export default async function HelpPage() {
  const s = await getSettings();
  const email = s.careEmail.trim(); // shown only when set in Settings: never a made-up address
  const payments = [s.codEnabled && 'cash on delivery', s.bkashEnabled && 'bKash', s.nagadEnabled && 'Nagad', s.cardEnabled && 'Visa, Mastercard and Amex cards'].filter(Boolean).join(', ');
  const sections: { id: string; title: string; icon: React.ReactNode; faqs: { q: string; a: string }[] }[] = [
    {
      id: 'delivery',
      title: 'Delivery',
      icon: <TruckIcon />,
      faqs: [
        {
          q: 'How much is delivery?',
          a: `Delivery is free on orders over ${formatMoney(s.freeShippingThreshold)}. Otherwise it’s ${formatMoney(s.dhakaRate)} inside Dhaka and ${formatMoney(s.outsideDhakaRate)} anywhere else in Bangladesh. Next-day express delivery in Dhaka is ${formatMoney(s.expressRate)}.`,
        },
        {
          q: 'How long will my order take?',
          a: 'Inside Dhaka, 1–2 working days; the rest of Bangladesh, 3–5 working days. Express orders placed in Dhaka by 2 pm arrive the next working day. Friday and public holidays are not working days, so allow a little longer around Eid.',
        },
        { q: 'How do I track my order?', a: 'We text you a tracking link as soon as your order leaves our studio, and the courier calls before delivering. Signed-in customers can also follow progress under Account → Orders.' },
        { q: 'Where do you deliver?', a: 'To every district in Bangladesh, all 64 of them. We don’t ship outside Bangladesh yet.' },
      ],
    },
    {
      id: 'returns',
      title: 'Exchanges & returns',
      icon: <ReturnIcon />,
      faqs: [
        { q: 'What is your exchange and returns policy?', a: `Exchange or return unworn pieces with their tags within ${s.returnWindowDays} days of delivery. We collect them from you at no charge.` },
        { q: 'How do I start a return?', a: 'Sign in, open the order under Account → Orders and choose “Start a return”, and we’ll book a pickup. Guests can call or email client care with their order number.' },
        { q: 'When will I be refunded?', a: 'Within 5 working days of your return reaching our studio: to the bKash, Nagad or card you paid with, or for cash-on-delivery orders to a bKash, Nagad or bank account of your choice.' },
        { q: 'Can I exchange for a different size?', a: 'Yes. Start a return and tell us the size you need; the courier brings the new size when they collect the original.' },
      ],
    },
    {
      id: 'sizing',
      title: 'Sizing',
      icon: <RulerIcon size={22} />,
      faqs: [
        { q: 'How do your sizes run?', a: 'Most pieces fit true to size. Each product page shows a fit summary from customer reviews and a full size guide.' },
        { q: 'I’m between sizes. Which should I choose?', a: 'Size up for a relaxed fit or layering, size down for a closer fit. Panjabi and kurta are cut with room through the body; our tailoring is cut closer.' },
      ],
    },
    {
      id: 'payment',
      title: 'Payment & security',
      icon: <ChatIcon />,
      faqs: [
        { q: 'Which payment methods do you accept?', a: `We accept ${payments}. Cash on delivery is available on orders up to ${formatMoney(s.codMaxTotal)}.` },
        { q: 'Can I check my parcel before paying cash?', a: 'Yes. Open the parcel in front of the courier and pay once you’re happy. If something is wrong, hand it back and we’ll sort it out.' },
        { q: 'Is my payment secure?', a: 'bKash, Nagad and card payments are confirmed on the provider’s own secure page with your PIN or OTP. We never see or store your PIN or full card number.' },
        { q: 'Do your prices include VAT?', a: `Yes. Every price includes VAT at ${s.vatRateBps / 100}%, and your receipt shows how much of the total is VAT. There’s nothing extra to pay at checkout apart from delivery.` },
      ],
    },
  ];

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: sections.flatMap((sec) => sec.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqLd) }} />
      <div className="px-gutter pt-6 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
        <div className="mb-8 flex flex-col gap-3 md:mb-14 md:gap-4">
          <span className="text-[12px] text-graphite">Client care</span>
          <h1 className="text-[clamp(34px,3.9vw,56px)] leading-none tracking-[-0.035em]">How can we help?</h1>
          {/* Phones: the topics are one row that swipes. */}
          <nav aria-label="Help topics" className="rail mt-4 flex flex-wrap gap-2 max-md:mt-2 max-md:flex-nowrap max-md:gap-1.5">
            {[...sections.map((x) => ({ id: x.id, title: x.title })), { id: 'contact', title: 'Contact us' }].map((x) => (
              <a key={x.id} href={`#${x.id}`} className="opt rounded-full px-4 whitespace-nowrap">
                {x.title}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-start gap-x-20 gap-y-10 md:gap-y-14">
          <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-10 md:gap-14">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-title`} className="scroll-mt-28">
                <div className="mb-4 flex items-center gap-3">
                  {sec.icon}
                  <h2 id={`${sec.id}-title`} className="text-[20px] tracking-[-0.02em] md:text-[22px]">
                    {sec.title}
                  </h2>
                </div>
                <div>
                  {sec.faqs.map((f) => (
                    <details key={f.q} className="disclosure">
                      <summary>{f.q}</summary>
                      <p className="disclosure-body max-w-[64ch]">{f.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            ))}

            <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-28 border-t border-hairline pt-10">
              <h2 id="privacy-title" className="mb-3 text-[18px] tracking-[-0.015em]">
                Privacy
              </h2>
              <p className="max-w-[68ch] text-[14px] leading-relaxed text-body">
                We collect only what we need to fulfil your order and run your account. We never sell your data. Passwords are stored as salted one-way hashes, card numbers
                and wallet PINs never reach us, and you can ask us to export or delete your data at any time by contacting client care.
              </p>
            </section>
            <section id="terms" aria-labelledby="terms-title" className="scroll-mt-28">
              <h2 id="terms-title" className="mb-3 text-[18px] tracking-[-0.015em]">
                Terms of sale
              </h2>
              <p className="max-w-[68ch] text-[14px] leading-relaxed text-body">
                Prices are in Bangladeshi taka (BDT) and include VAT. A contract is formed when we confirm your order by email or SMS. If a piece becomes unavailable after
                you order, we will refund you in full. These terms are governed by the laws of Bangladesh.
              </p>
            </section>
            <section id="accessibility" aria-labelledby="a11y-title" className="scroll-mt-28">
              <h2 id="a11y-title" className="mb-3 text-[18px] tracking-[-0.015em]">
                Accessibility
              </h2>
              <p className="max-w-[68ch] text-[14px] leading-relaxed text-body">
                We design to WCAG 2.2 AA: every page works with a keyboard and screen reader, text meets contrast guidelines, and status is never shown by colour alone. If
                something gets in your way, tell us and we’ll fix it.
              </p>
            </section>
          </div>

          <aside id="contact" aria-labelledby="contact-title" className="flex max-w-[420px] flex-[1_1_320px] scroll-mt-28 flex-col gap-6 rounded-card bg-bone p-6 md:sticky md:p-8 md:top-[calc(var(--header-h,64px)+24px)]">
            <h2 id="contact-title" className="text-[22px] tracking-[-0.02em]">
              Contact client care
            </h2>
            <p className="text-[14px] leading-relaxed text-body">{s.careHours}. We reply to every message within one working day.</p>
            <ul className="flex flex-col gap-4 text-[14px]">
              {email ? (
                <li className="flex items-center gap-3">
                  <MailIcon className="shrink-0" />
                  <a href={`mailto:${email}`} className="break-all underline underline-offset-4">
                    {email}
                  </a>
                </li>
              ) : null}
              {whatsappLink(s.carePhone) ? (
                <li className="flex items-center gap-3">
                  <WhatsAppIcon className="shrink-0" />
                  <a href={whatsappLink(s.carePhone)!} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    Message us on WhatsApp
                  </a>
                </li>
              ) : null}
              {s.carePhone ? (
                <li className="flex items-center gap-3">
                  <PhoneIcon className="shrink-0" />
                  <a href={`tel:${s.carePhone.replace(/[^\d+]/g, '')}`} className="underline underline-offset-4">
                    {s.carePhone}
                  </a>
                </li>
              ) : null}
            </ul>
            <div className="flex flex-col gap-2 border-t border-line pt-5 text-[13px]">
              <span className="font-medium">Have an order number?</span>
              <span className="text-graphite">Signed-in customers can track orders and start returns themselves.</span>
              <Link href="/account/orders" className="link mt-1 self-start">
                Go to your orders
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
