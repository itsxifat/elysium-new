import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/store/AuthForms';
import { getCurrentUser } from '@/lib/auth';
import { safeNextPath } from '@/lib/utils';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false, follow: true } };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function RegisterPage({ searchParams }: Props) {
  const next = safeNextPath((await searchParams).next, '');
  if (await getCurrentUser()) redirect(next || '/account');

  return (
    <div className="px-gutter pt-8 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mx-auto flex max-w-[480px] flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h1 className="text-[clamp(32px,2.8vw,40px)] leading-none tracking-[-0.03em]">Create an account</h1>
          <p className="text-[14px] text-graphite">
            Already have one?{' '}
            <Link href={`/account/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-ink underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
        <RegisterForm next={next} />
      </div>
    </div>
  );
}
