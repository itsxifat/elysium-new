'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AnalyticsIcon,
  CloseIcon,
  CourierIcon,
  CustomersIcon,
  DashboardIcon,
  DiscountIcon,
  InventoryIcon,
  MenuIcon,
  OrdersIcon,
  ProductsIcon,
  PurchaseIcon,
  ReviewsIcon,
  SettingsIcon,
  ShieldIcon,
  StorefrontIcon,
  SupplierIcon,
  TasksIcon,
} from '@/components/icons';
import { Mark } from '@/components/ui';
import { cn, initials } from '@/lib/utils';

type Badges = { orders: number; reviews: number; lowStock: number; tasks: number };

export function AdminNav({ badges, user }: { badges: Badges; user: { name: string; email: string } }) {
  const pathname = usePathname();
  // Phones: the sections fold away behind a Menu button, so every page starts with its own content.
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const waiting = badges.orders + badges.reviews + badges.tasks;
  const groups = [
    {
      label: '',
      items: [
        { href: '/admin', label: 'Dashboard', icon: DashboardIcon, exact: true },
        { href: '/admin/analytics', label: 'Analytics', icon: AnalyticsIcon },
      ],
    },
    {
      label: 'Sales',
      items: [
        { href: '/admin/orders', label: 'Orders', icon: OrdersIcon, badge: badges.orders, urgent: true },
        { href: '/admin/couriers', label: 'Couriers', icon: CourierIcon },
        { href: '/admin/discounts', label: 'Discounts', icon: DiscountIcon },
      ],
    },
    {
      label: 'Customers',
      items: [
        { href: '/admin/customers', label: 'Contacts', icon: CustomersIcon },
        { href: '/admin/tasks', label: 'Follow-ups', icon: TasksIcon, badge: badges.tasks, urgent: true },
        { href: '/admin/reviews', label: 'Reviews', icon: ReviewsIcon, badge: badges.reviews, urgent: true },
        { href: '/admin/fraud-check', label: 'Fraud check', icon: ShieldIcon },
      ],
    },
    {
      label: 'Catalogue',
      items: [
        { href: '/admin/products', label: 'Products', icon: ProductsIcon },
        { href: '/admin/inventory', label: 'Inventory', icon: InventoryIcon, badge: badges.lowStock },
        { href: '/admin/purchase-orders', label: 'Purchase orders', icon: PurchaseIcon },
        { href: '/admin/suppliers', label: 'Suppliers', icon: SupplierIcon },
      ],
    },
    { label: 'Store', items: [{ href: '/admin/settings', label: 'Settings', icon: SettingsIcon }] },
  ];

  return (
    <nav aria-label="Admin" className="flex min-h-full flex-col gap-4 px-3 py-4 text-paper max-md:gap-0 max-md:py-0 short:gap-2 short:py-3">
      <div className="flex items-center justify-between max-md:h-14">
        <Link href="/admin" className="flex min-h-11 items-center gap-3 px-2.5 short:min-h-9">
          <Mark tone="white" size={28} />
          <span className="flex flex-col gap-0.5">
            <span className="text-[14px] font-semibold tracking-[-0.01em]">Elysium</span>
            <span className="text-[11px] text-ash">Admin</span>
          </span>
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="admin-sections"
          onClick={() => setOpen((o) => !o)}
          className="relative inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium hover:bg-[#1F1F1F] md:hidden"
        >
          {open ? <CloseIcon /> : <MenuIcon />}
          {open ? 'Close' : 'Menu'}
          {!open && waiting ? (
            <span className="tabular min-w-[20px] rounded-full bg-paper px-1.5 py-[3px] text-center text-[11px] leading-none font-semibold text-ink">
              {waiting}
              <span className="sr-only"> need attention</span>
            </span>
          ) : null}
        </button>
      </div>
      <div
        id="admin-sections"
        className={cn(
          'flex flex-1 flex-col gap-4 max-md:max-h-[calc(100dvh-56px)] max-md:gap-6 max-md:overflow-y-auto max-md:overscroll-contain max-md:pt-2 max-md:pb-5 short:gap-2.5',
          !open && 'max-md:hidden',
        )}
      >
      {groups.map((g) => (
        <div key={g.label || 'main'} className="flex flex-col gap-0.5">
          {g.label ? <span className="px-2.5 pb-1.5 text-[11px] text-[#8C8C8C] short:pb-1">{g.label}</span> : null}
          {g.items.map((it) => {
            const current = 'exact' in it && it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + '/');
            const Icon = it.icon;
            const badge = 'badge' in it ? it.badge : 0;
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={current ? 'page' : undefined}
                // Desk: compact 32px rows (28px on short laptop screens) so every section fits. Phones keep 44px tap targets.
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-2.5 text-[13px] font-medium md:min-h-8 md:rounded-[10px] short:min-h-7',
                  current ? 'bg-paper text-ink' : 'text-[#D4D4D4] hover:bg-[#1F1F1F] hover:text-paper',
                )}
              >
                <Icon />
                <span className="flex-1">{it.label}</span>
                {badge ? (
                  <span
                    className={cn(
                      'tabular min-w-[22px] rounded-full px-1.5 py-[3px] text-center text-[11px] leading-none font-semibold',
                      current ? 'bg-ink text-paper' : 'urgent' in it && it.urgent ? 'bg-paper text-ink' : 'bg-[#2A2A2A] text-paper',
                    )}
                  >
                    {badge}
                    <span className="sr-only"> need attention</span>
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
      {/* Phones only: on wider screens these sit in the top bar. */}
      <div className="mt-auto flex flex-col gap-0.5 md:hidden">
        <Link href="/" className="flex min-h-11 items-center gap-3 px-2.5 text-[13px] font-medium text-[#BDBDBD] hover:text-paper">
          <StorefrontIcon />
          View store
        </Link>
        <div className="mt-3 flex items-center gap-3 border-t border-[#2A2A2A] px-2.5 pt-3">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper text-[12px] font-semibold text-ink">
            {initials(user.name)}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-[13px] font-medium">{user.name}</span>
            <span className="truncate text-[11px] text-ash">{user.email}</span>
          </span>
        </div>
      </div>
      </div>
    </nav>
  );
}
