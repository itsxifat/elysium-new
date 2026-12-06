import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/store/AuthForms';
import { getCurrentUser } from '@/lib/auth';
import { safeNextPath } from '@/lib/utils';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: true } };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const next = safeNextPath((await searchParams).next, '');
  const user = await getCurrentUser();
  if (user) redirect(next || (user.role === 'admin' ? '/admin' : '/account'));

  return (
    <div className="px-gutter pt-8 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mx-auto grid max-w-[1040px] grid-cols-1 gap-x-24 gap-y-10 md:grid-cols-2 md:gap-y-16">
        <section aria-labelledby="signin-title" className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 id="signin-title" className="text-[clamp(32px,2.8vw,40px)] leading-none tracking-[-0.03em]">
              Sign in
            </h1>
            <p className="text-[14px] text-graphite">Track orders, start returns and check out faster.</p>
          </div>
          <LoginForm next={next} />
        </section>
        <section aria-labelledby="new-title" className="flex flex-col gap-6 rounded-card bg-bone p-6 md:self-start md:p-10">
          <h2 id="new-title" className="text-[22px] tracking-[-0.02em]">
            New to Elysium?
          </h2>
          <ul className="flex flex-col gap-3 text-[14px] text-body">
            {['Track every order and start returns in a few taps', 'Save addresses for one-step checkout', 'Keep your saved pieces on every device', 'Early access to new collections'].map((t) => (
              <li key={t} className="flex gap-3">
                <span aria-hidden="true" className="mt-2 h-[5px] w-[5px] rounded-full shrink-0 bg-ink" />
                {t}
              </li>
            ))}
          </ul>
          <Link href={`/account/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="btn btn-secondary btn-lg self-start max-md:self-stretch">
            Create an account
          </Link>
        </section>
      </div>
    </div>
  );
}
