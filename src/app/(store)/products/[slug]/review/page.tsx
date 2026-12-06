import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from '@/components/icons';
import { ReviewForm } from '@/components/store/ReviewForm';
import { ProductImage } from '@/components/ui';
import { getProduct } from '@/lib/catalog';
import { formatMoney } from '@/lib/money';
import { sortSizes } from '@/lib/taxonomy';

export const revalidate = 600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return {
    title: product ? `Review the ${product.name}` : 'Write a review',
    robots: { index: false, follow: true },
  };
}

export default async function WriteReviewPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const sizes = sortSizes([...new Set(product.colours.flatMap((c) => c.sizes.map((s) => s.size)))]);

  return (
    <div className="px-gutter pt-8 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mx-auto max-w-[1120px]">
        <Link href={`/products/${product.slug}`} className="link-u inline-flex min-h-8 items-center gap-2.5 text-[13px] font-medium">
          <ArrowLeft />
          Back to {product.name}
        </Link>
        <h1 className="mt-6 mb-3 text-[clamp(32px,2.8vw,40px)] leading-[1.05] tracking-[-0.03em]">Write a review</h1>
        <p className="max-w-[56ch] text-[15px] leading-relaxed text-graphite">
          Tell others how it fits, feels and wears. Every review is checked against our guidelines before it is published.
        </p>

        <div className="mt-12 flex flex-wrap items-start gap-x-20 gap-y-12">
          <aside className="flex max-w-[340px] flex-[1_1_280px] flex-col gap-8">
            <div className="flex gap-4">
              <ProductImage
                src={product.images[0]?.url}
                alt={product.name}
                tone={product.colours[0]?.hex}
                sizes="96px"
                className="aspect-[3/4] w-24 shrink-0 rounded-xl"
              />
              <div className="flex flex-col gap-1.5 text-[13px]">
                <span className="font-medium">{product.name}</span>
                <span className="text-graphite">{product.colours.map((c) => c.name).join(', ')}</span>
                <span className="tabular text-graphite">{formatMoney(product.price)}</span>
              </div>
            </div>
            <div className="flex flex-col gap-3.5 rounded-card bg-bone p-6">
              <h2 className="text-[13px] font-semibold tracking-normal">Review guidelines</h2>
              <ul className="flex flex-col gap-2.5 text-[13px] leading-relaxed text-body">
                {[
                  'Write about the piece: fit, fabric, how it wears.',
                  'Leave out personal details such as addresses or order numbers.',
                  'Links and comments about delivery are held for our team to read first.',
                ].map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-2 h-[5px] w-[5px] shrink-0 rounded-full bg-ink" />
                    <span>{t}</span>
                  </li>
                ))}
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 h-[5px] w-[5px] shrink-0 rounded-full bg-ink" />
                  <span>
                    Questions about an order?{' '}
                    <Link href="/help#contact" className="underline underline-offset-4">
                      Contact client care
                    </Link>{' '}
                    instead.
                  </span>
                </li>
              </ul>
            </div>
          </aside>
          <div className="max-w-[680px] min-w-0 flex-[2_1_520px]">
            <ReviewForm productId={product.id} productName={product.name} slug={product.slug} sizes={sizes} />
          </div>
        </div>
      </div>
    </div>
  );
}
