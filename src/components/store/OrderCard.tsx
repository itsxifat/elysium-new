import Link from 'next/link';
import { ChevronRight } from '@/components/icons';
import { Chip, ProductImage } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { RETURN_STATUS } from '@/lib/order-status';
import { formatDate } from '@/lib/utils';
import type { ChipTone } from '@/lib/order-status';

export type OrderSummary = {
  number: string;
  createdAt: Date;
  total: number;
  status: string;
  paymentStatus: string;
  items: { id: string; name: string; colourHex: string; productSlug: string; quantity: number; image: string | null }[];
  returns: { status: string }[];
};

function customerChip(o: OrderSummary): { label: string; tone: ChipTone } {
  const openReturn = o.returns.find((r) => r.status === 'requested' || r.status === 'received');
  if (openReturn) return RETURN_STATUS[openReturn.status]!;
  if (o.paymentStatus === 'refunded') return { label: 'Refunded', tone: 'outline' };
  if (o.status === 'cancelled') return { label: 'Cancelled', tone: 'outline' };
  if (o.status === 'delivered') return { label: 'Delivered', tone: 'neutral' };
  if (o.status === 'fulfilled') return { label: 'On its way', tone: 'ink' };
  return { label: 'Being prepared', tone: 'attention' };
}

export function OrderCard({ order }: { order: OrderSummary }) {
  const chip = customerChip(order);
  const count = order.items.reduce((s, i) => s + i.quantity, 0);
  const names = order.items.map((i) => i.name);
  const summary = names.length > 1 ? `${names[0]} and ${names.length - 1} more` : names[0];
  return (
    // On phones the whole card is the link to the order (the link's box stretches over it), with a
    // chevron in place of the button.
    <article className="relative overflow-hidden rounded-card bg-paper shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-hairline px-6 py-5 max-md:flex-nowrap max-md:items-start max-md:px-5 max-md:py-4">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5 text-[13px] max-md:gap-x-3 max-md:gap-y-1">
          <span className="font-medium max-md:w-full">{order.number}</span>
          <span className="text-graphite">
            <span className="max-md:hidden">Placed </span>
            {formatDate(order.createdAt)}
          </span>
          <span className="tabular text-graphite">{formatMoney(order.total)}</span>
        </div>
        <Chip tone={chip.tone}>{chip.label}</Chip>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-5 px-6 py-5 max-md:flex-nowrap max-md:gap-x-3 max-md:px-5 max-md:py-4">
        <div className="flex min-w-0 items-center gap-2">
          {order.items.slice(0, 3).map((it) => (
            <ProductImage key={it.id} src={it.image} alt="" tone={it.colourHex} sizes="60px" className="aspect-[3/4] w-[60px] shrink-0 rounded-[10px] max-md:w-11" />
          ))}
          <span className="ml-2 min-w-0 text-[13px] text-body max-md:line-clamp-2">
            {summary} · {count} {count === 1 ? 'item' : 'items'}
          </span>
        </div>
        <Link
          href={`/account/orders/${order.number}`}
          aria-label={`View order ${order.number}`}
          className="btn btn-primary h-11 text-[12px] max-md:static max-md:w-6 max-md:shrink-0 max-md:bg-transparent max-md:px-0 max-md:text-ink max-md:after:absolute max-md:after:inset-0 max-md:after:rounded-card max-md:after:content-['']"
        >
          <span className="max-md:hidden">View order</span>
          <ChevronRight className="md:hidden" />
        </Link>
      </div>
    </article>
  );
}
