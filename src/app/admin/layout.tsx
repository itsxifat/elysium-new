import type { Metadata } from 'next';
import { logout } from '@/actions/auth';
import { AdminNav } from '@/components/admin/AdminNav';
import { LogoutIcon, SearchIcon } from '@/components/icons';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { endOfDhakaDay } from '@/lib/utils';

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
    <div className="flex min-h-dvh flex-wrap bg-bone text-ink max-md:content-start print:block print:min-h-0 print:bg-paper">
      <a href="#admin-main" className="skip-link">
        Skip to content
      </a>
      <aside className="dark flex-[1_1_232px] bg-ink print:hidden max-md:sticky max-md:top-0 max-md:z-30 md:sticky md:top-0 md:h-dvh md:max-w-[232px] md:overflow-y-auto">
        <AdminNav badges={{ orders, reviews, lowStock, tasks }} user={{ name: user.name, email: user.email }} />
      </aside>
      <div className="flex min-w-0 flex-[999_1_560px] flex-col">
        <header className="flex min-h-16 items-center justify-between gap-4 bg-paper px-8 py-2.5 print:hidden max-md:min-h-14 max-md:gap-2 max-md:px-4">
          <form action="/admin/search" role="search" className="relative max-w-[440px] flex-[0_1_440px]">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="admin-search" className="sr-only">
              Search orders, products and contacts
            </label>
            <input id="admin-search" name="q" type="search" placeholder="Search orders, products, contacts" className="field h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </form>
          <form action={logout}>
            <button type="submit" className="btn btn-quiet btn-sm max-md:h-10 max-md:w-10 max-md:px-0" aria-label="Sign out">
              <LogoutIcon />
              <span className="max-md:hidden">Sign out</span>
            </button>
          </form>
        </header>
        <main id="admin-main" tabIndex={-1} className="flex flex-col gap-6 p-[clamp(16px,2.2vw,32px)] outline-none print:block print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
