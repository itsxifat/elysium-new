import type { Metadata } from 'next';
import { logout } from '@/actions/auth';
import { AccountNav } from '@/components/store/AccountNav';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const since = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/account');
  const [saved, row] = await Promise.all([
    db.wishlistItem.count({ where: { ownerKey: `u:${user.id}` } }),
    db.user.findUnique({ where: { id: user.id }, select: { createdAt: true } }),
  ]);
  return (
    <div className="px-gutter pt-6 pb-16 md:pt-14 md:pb-[clamp(80px,8.9vw,128px)]">
      <div className="mb-5 flex items-baseline justify-between gap-x-6 gap-y-3 max-md:items-start md:mb-12 md:flex-wrap">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2 max-md:flex-col max-md:gap-y-1.5">
          <p className="text-[clamp(28px,2.8vw,40px)] leading-none font-medium tracking-[-0.03em]">Hello, {user.name.split(' ')[0]}</p>
          {row ? <span className="text-[13px] text-graphite">Member since {since.format(row.createdAt)}</span> : null}
        </div>
        <form action={logout}>
          <button type="submit" className="min-h-11 text-[13px] underline underline-offset-4 max-md:-mt-2.5 max-md:whitespace-nowrap">
            Sign out
          </button>
        </form>
      </div>
      <div className="flex flex-wrap items-start gap-x-20 gap-y-6 md:gap-y-10">
        <AccountNav saved={saved} isAdmin={user.role === 'admin'} />
        <div className="min-w-0 flex-[999_1_560px]">{children}</div>
      </div>
    </div>
  );
}
