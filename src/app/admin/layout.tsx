import type { Metadata } from 'next';
import { logout } from '@/actions/auth';
import { AdminNav } from '@/components/admin/AdminNav';
import Link from 'next/link';
import { LogoutIcon, SearchIcon, StorefrontIcon } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { endOfDhakaDay, initials } from '@/lib/utils';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Elysium Admin' },
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const [orders, reviews, lowStock, tasks] = await Promise.all([
    db.order.count({ where: { status: 'unfulfilled' } }),
    db.review.count({ where: { status: 'pending' } }),
    // At or below each variant's own reorder point.
    db.variant.count({ where: { stock: { lte: db.variant.fields.reorderPoint }, product: { status: 'active' } } }),
    db.crmTask.count({ where: { done: false, assignee: user.name, dueAt: { lte: endOfDhakaDay() } } }),
  ]);

  return (
    // Phones: the sidebar is a top bar with a Menu button. Tablets and up: a fixed sidebar column
    // beside the page, so it never drops onto a row of its own.
    <div className="flex min-h-dvh flex-col bg-bone text-ink md:grid md:grid-cols-[216px_minmax(0,1fr)] lg:grid-cols-[232px_minmax(0,1fr)] print:block print:min-h-0 print:bg-paper">
      <a href="#admin-main" className="skip-link">
        Skip to content
      </a>
      <aside className="dark bg-ink print:hidden max-md:sticky max-md:top-0 max-md:z-30 md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:overscroll-contain">
        <AdminNav badges={{ orders, reviews, lowStock, tasks }} user={{ name: user.name, email: user.email }} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center justify-between gap-4 bg-paper px-8 py-2.5 print:hidden max-md:min-h-14 max-md:gap-2 max-md:px-4">
          <form action="/admin/search" role="search" className="relative max-w-[440px] flex-[0_1_440px]">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="admin-search" className="sr-only">
              Search orders, products and contacts
            </label>
            <input id="admin-search" name="q" type="search" placeholder="Search orders, products, contacts" className="field h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </form>
          <div className="flex shrink-0 items-center gap-2">
            {/* Wider screens: the store link and who is signed in live up here, so the sidebar fits a laptop screen. */}
            <Link href="/" className="btn btn-quiet btn-sm max-md:hidden">
              <StorefrontIcon />
              View store
            </Link>
            <span className="flex items-center gap-2.5 px-2 max-lg:hidden" title={user.email}>
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-paper">
                {initials(user.name)}
              </span>
              <span className="max-w-[160px] truncate text-[13px] font-medium">{user.name}</span>
            </span>
            <form action={logout}>
              <button type="submit" className="btn btn-quiet btn-sm max-md:h-10 max-md:w-10 max-md:px-0" aria-label="Sign out">
                <LogoutIcon />
                <span className="max-md:hidden">Sign out</span>
              </button>
            </form>
          </div>
        </header>
        <main id="admin-main" tabIndex={-1} className="flex flex-col gap-6 p-[clamp(16px,2.2vw,32px)] outline-none print:block print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
