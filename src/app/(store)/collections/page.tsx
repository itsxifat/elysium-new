import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/ui';
import { getCollections } from '@/lib/catalog';
import { placeholderStyle } from '@/lib/tones';

export const revalidate = 600;

export const metadata: Metadata = {
  title: 'Collections',
  description: 'Every Elysium collection and edit: the season’s first collection, the winter and festive edits, and year-round essentials.',
  alternates: { canonical: '/collections' },
};

export default async function CollectionsPage() {
  const collections = (await getCollections()).filter((c) => c.count > 0);
  return (
    <div className="px-gutter pt-6 pb-[clamp(64px,8.9vw,128px)] md:pt-10">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Collections' }]} />
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-3 md:mt-6 md:mb-14 md:gap-y-5">
        <h1 className="text-[clamp(34px,3.9vw,56px)] leading-none tracking-[-0.035em]">Collections</h1>
        <p className="max-w-[40ch] text-[14px] leading-relaxed text-graphite">
          Seasonal collections and considered edits, each built around a single idea.
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-10 md:grid-cols-2 md:gap-y-16">
        {collections.map((c, i) => (
          <li key={c.slug} className={i === 0 ? 'md:col-span-2' : undefined}>
            <Link href={`/collections/${c.slug}`} className="group flex flex-col gap-3.5 md:gap-5">
              {(() => {
                const src = i === 0 ? c.banner || c.image : c.image;
                return (
                  <div className={`ph overflow-hidden ${i === 0 ? 'aspect-[4/3] md:aspect-[16/9]' : 'aspect-[4/5]'}`} style={src ? undefined : placeholderStyle(c.tone)}>
                    {src ? (
                      <Image
                        src={src}
                        alt=""
                        fill
                        priority={i === 0}
                        sizes={i === 0 ? '100vw' : '(max-width: 768px) 100vw, 50vw'}
                        className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                      />
                    ) : null}
                  </div>
                );
              })()}
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-[20px] tracking-[-0.02em] md:text-[24px]">{c.name}</h2>
                <span className="link shrink-0 max-md:text-[13px]">Shop {c.count} pieces</span>
              </div>
              {c.description ? <p className="-mt-2 max-w-[56ch] text-[14px] leading-relaxed text-graphite max-md:-mt-1 max-md:line-clamp-2">{c.description}</p> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
