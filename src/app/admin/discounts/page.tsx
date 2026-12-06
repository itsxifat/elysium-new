import { DiscountForm, DiscountRowActions } from '@/components/admin/DiscountForms';
import { Card, PageHeader } from '@/components/admin/ui';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { describeDiscount } from '@/lib/discounts';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Discounts' };

export default async function DiscountsPage() {
  await requireAdmin();
  const [discounts, impact] = await Promise.all([
    db.discount.findMany({ orderBy: [{ active: 'desc' }, { createdAt: 'desc' }] }),
    db.order.groupBy({ by: ['discountCode'], where: { discountCode: { not: null }, status: { not: 'cancelled' } }, _sum: { discountTotal: true, total: true }, _count: { _all: true } }),
  ]);
  const byCode = new Map(impact.map((i) => [i.discountCode, i]));
  const now = new Date();
  const state = (d: (typeof discounts)[number]) => {
    if (!d.active) return { label: 'Off', tone: 'outline' as const };
    if (d.endsAt && d.endsAt < now) return { label: 'Expired', tone: 'neutral' as const };
    if (d.startsAt && d.startsAt > now) return { label: 'Scheduled', tone: 'neutral' as const };
    if (d.usageLimit != null && d.usedCount >= d.usageLimit) return { label: 'Used up', tone: 'neutral' as const };
    return { label: 'Live', tone: 'positive' as const };
  };

  return (
    <>
      <PageHeader title="Discounts" note="Codes customers enter in the bag. Each order can use one code." />
      <div className="flex flex-wrap items-start gap-4">
        <Card title="Codes" className="flex-[2_1_600px]" pad={false}>
          {discounts.length ? (
            <>
            <ul className="md:hidden">
              {discounts.map((d) => {
                const st = state(d);
                const i = byCode.get(d.code);
                return (
                  <li key={d.id} className="flex flex-col gap-1.5 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2">
                        <span className="tabular text-[14px] font-medium">{d.code}</span>
                        <Chip tone={st.tone}>{st.label}</Chip>
                      </span>
                      <DiscountRowActions id={d.id} active={d.active} code={d.code} />
                    </div>
                    <span className="text-[12px] text-graphite">
                      {describeDiscount(d)}
                      {d.endsAt ? ` · ends ${formatDate(d.endsAt)}` : ''}
                      {d.description ? ` · ${d.description}` : ''}
                    </span>
                    <span className="tabular text-[12px]">
                      Used {d.usedCount}
                      {d.usageLimit != null ? ` of ${d.usageLimit}` : ''} · {formatMoney(i?._sum.total ?? 0)} in sales · {formatMoney(i?._sum.discountTotal ?? 0)} given away
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="overflow-x-auto max-md:hidden">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Status</th>
                    <th scope="col">Used</th>
                    <th scope="col" className="num">
                      Sales
                    </th>
                    <th scope="col" className="num">
                      Given away
                    </th>
                    <th scope="col" className="num">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {discounts.map((d) => {
                    const s = state(d);
                    const i = byCode.get(d.code);
                    return (
                      <tr key={d.id}>
                        <td>
                          <span className="flex flex-col gap-0.5">
                            <span className="tabular font-medium">{d.code}</span>
                            <span className="text-[12px] text-graphite">
                              {describeDiscount(d)}
                              {d.endsAt ? ` · ends ${formatDate(d.endsAt)}` : ''}
                            </span>
                            {d.description ? <span className="text-[12px] text-graphite">{d.description}</span> : null}
                          </span>
                        </td>
                        <td>
                          <Chip tone={s.tone}>{s.label}</Chip>
                        </td>
                        <td className="tabular whitespace-nowrap text-graphite">
                          {d.usedCount}
                          {d.usageLimit != null ? ` / ${d.usageLimit}` : ''}
                        </td>
                        <td className="num">{formatMoney(i?._sum.total ?? 0)}</td>
                        <td className="num">{formatMoney(i?._sum.discountTotal ?? 0)}</td>
                        <td className="num">
                          <DiscountRowActions id={d.id} active={d.active} code={d.code} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="px-6 py-10 text-center text-[13px] text-graphite">No discount codes yet.</p>
          )}
        </Card>
        <Card title="New code" className="flex-[1_1_320px]">
          <DiscountForm />
        </Card>
      </div>
    </>
  );
}
