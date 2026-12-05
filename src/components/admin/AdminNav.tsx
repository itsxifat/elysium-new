'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AnalyticsIcon,
  CustomersIcon,
  DashboardIcon,
  DiscountIcon,
  InventoryIcon,
  OrdersIcon,
  ProductsIcon,
  PurchaseIcon,
  ReviewsIcon,
  SettingsIcon,
  StorefrontIcon,
  SupplierIcon,
  TasksIcon,
} from '@/components/icons';
import { Mark } from '@/components/ui';
import { cn, initials } from '@/lib/utils';

type Badges = { orders: number; reviews: number; lowStock: number; tasks: number };

export function AdminNav({ badges, user }: { badges: Badges; user: { name: string; email: string } }) {
  const pathname = usePathname();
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
        { href: '/admin/discounts', label: 'Discounts', icon: DiscountIcon },
      ],
    },
    {
      label: 'Customers',
      items: [
        { href: '/admin/customers', label: 'Contacts', icon: CustomersIcon },
        { href: '/admin/tasks', label: 'Follow-ups', icon: TasksIcon, badge: badges.tasks, urgent: true },
        { href: '/admin/reviews', label: 'Reviews', icon: ReviewsIcon, badge: badges.reviews, urgent: true },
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
    <nav aria-label="Admin" className="flex min-h-full flex-col gap-6 px-3 py-5 text-paper">
      <Link href="/admin" className="flex min-h-11 items-center gap-3 px-2.5">
        <Mark tone="white" size={28} />
        <span className="flex flex-col gap-0.5">
          <span className="text-[14px] font-semibold tracking-[-0.01em]">Elysium</span>
          <span className="text-[11px] text-ash">Admin</span>
        </span>
      </Link>
      {groups.map((g) => (
        <div key={g.label || 'main'} className="flex flex-col gap-0.5">
          {g.label ? <span className="px-2.5 pb-1.5 text-[11px] text-[#8C8C8C]">{g.label}</span> : null}
          {g.items.map((it) => {
            const current = 'exact' in it && it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + '/');
            const Icon = it.icon;
            const badge = 'badge' in it ? it.badge : 0;
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-2.5 text-[13px] font-medium',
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
      <div className="mt-auto flex flex-col gap-0.5">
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
    </nav>
  );
}
