import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActivityForm, ContactForm, TaskForm, TaskItem } from '@/components/admin/CrmForms';
import { Card, Kpi } from '@/components/admin/ui';
import { ChevronLeft, MailIcon, PhoneIcon, WhatsAppIcon } from '@/components/icons';
import { Breadcrumbs, Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile, whatsappLink } from '@/lib/bd';
import { ACTIVITY_LABELS, SEGMENTS, SEGMENT_LABEL, contactStatsSql, tagList, type ActivityKind, type SegmentId } from '@/lib/crm';
import { db } from '@/lib/db';
import { formatMoney, formatTaka } from '@/lib/money';
import { ORDER_STATUS, PAYMENT_STATUS } from '@/lib/order-status';
import { SOURCE_LABELS, type TrafficSource } from '@/lib/track';
import { cn, dhakaDayNumber, formatDate, formatDay, formatWhen, plural, startOfDhakaDay } from '@/lib/utils';
import { PAYMENT_LABELS, type PaymentType } from '@/lib/validation';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) return { title: 'Contact' };
  const c = await db.contact.findUnique({ where: { id }, select: { name: true, email: true } });
  return { title: c ? c.name || c.email : 'Contact' };
}

const dt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' });

export default async function ContactPage({ params }: Props) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound();
  const contact = await db.contact.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, createdAt: true, addresses: { orderBy: { isDefault: 'desc' }, take: 2 } } },
      orders: { orderBy: { createdAt: 'desc' }, include: { items: { select: { quantity: true, category: true, size: true, returnedQty: true } } } },
      activities: { orderBy: { createdAt: 'desc' }, take: 50 },
      tasks: { orderBy: [{ done: 'asc' }, { dueAt: 'asc' }], take: 20 },
    },
  });
  if (!contact) notFound();

  const [stats, staff, reviews, wishlist] = await Promise.all([
    db.$queryRaw<{ orders: number; spend: number; segment: SegmentId }[]>`SELECT s.orders, s.spend, s.segment FROM (${contactStatsSql()}) s WHERE s."id" = ${id}`,
    db.user.findMany({ where: { role: 'admin' }, select: { name: true }, orderBy: { name: 'asc' } }),
    contact.userId ? db.review.count({ where: { userId: contact.userId } }) : Promise.resolve(0),
    contact.userId ? db.wishlistItem.count({ where: { ownerKey: `u:${contact.userId}` } }) : Promise.resolve(0),
  ]);
  const s = stats[0] ?? { orders: 0, spend: 0, segment: 'lead' as SegmentId };
  const segment = SEGMENTS.find((x) => x.id === s.segment)!;
  const live = contact.orders.filter((o) => o.status !== 'cancelled');
  const units = live.flatMap((o) => o.items).reduce((n, i) => n + i.quantity, 0);
  const returned = live.flatMap((o) => o.items).reduce((n, i) => n + i.returnedQty, 0);
  const refused = contact.orders.filter((o) => o.paymentType === 'cod' && o.status === 'cancelled' && o.fulfilledAt).length;
  const last = live[0];
  const daysSince = last ? dhakaDayNumber(new Date()) - dhakaDayNumber(last.createdAt) : null;

  // What they usually buy: most common category and size.
  const top = <T extends string>(xs: T[]) => {
    const m = new Map<T, number>();
    for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const items = live.flatMap((o) => o.items.flatMap((i) => Array<{ category: string; size: string }>(i.quantity).fill(i)));
  const favCategory = top(items.map((i) => i.category));
  const favSize = top(items.map((i) => i.size).filter((x) => x !== 'One size'));
  const favPayment = top(live.map((o) => o.paymentType));

  const wa = contact.phone ? whatsappLink(contact.phone) : null;
  const staffNames = staff.map((x) => x.name);
  const today = dhakaDayNumber(new Date());
  const tomorrow = new Date(startOfDhakaDay(new Date()).getTime() + 86_400_000 + 6 * 3_600_000).toISOString().slice(0, 10);
  const name = contact.name || contact.email;

  return (
    <>
      <div className="flex flex-col gap-4">
        <Breadcrumbs items={[{ label: 'Contacts', href: '/admin/customers' }, { label: name }]} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/admin/customers" aria-label="Back to contacts" className="icon-btn -ml-3 md:hidden">
                <ChevronLeft />
              </Link>
              <h1 className="text-[26px] leading-[1.1] tracking-[-0.02em]">{name}</h1>
              <Chip tone={s.segment === 'champion' || s.segment === 'loyal' ? 'positive' : s.segment === 'at_risk' ? 'attention' : 'neutral'}>{SEGMENT_LABEL[s.segment]}</Chip>
              {tagList(contact.tags).map((t) => (
                <Link key={t} href={`/admin/customers?tag=${encodeURIComponent(t)}`}>
                  <Chip tone="outline">{t}</Chip>
                </Link>
              ))}
            </div>
            <span className="text-[13px] text-graphite">
              Contact since {formatDate(contact.createdAt)}
              {contact.source ? ` · came from ${SOURCE_LABELS[contact.source as TrafficSource] ?? contact.source}` : ''}
              {contact.user ? ' · has an account' : ' · guest'}
              {contact.owner ? ` · looked after by ${contact.owner}` : ''}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {contact.phone ? (
              <a href={`tel:${contact.phone}`} className="btn btn-secondary h-10 text-[12px]">
                <PhoneIcon />
                Call
              </a>
            ) : null}
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary h-10 text-[12px]">
                <WhatsAppIcon />
                WhatsApp
              </a>
            ) : null}
            <a href={`mailto:${contact.email}`} className="btn btn-secondary h-10 text-[12px]">
              <MailIcon />
              Email
            </a>
          </div>
        </div>
      </div>

      <section aria-label="Customer value" className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
        <Kpi label="Lifetime spend" value={formatMoney(Math.round(s.spend))} hint="Net of refunds" />
        <Kpi label="Orders" value={String(s.orders)} hint={s.orders ? `Average ${formatTaka(s.spend / s.orders)}` : 'No orders yet'} />
        <Kpi label="Last order" value={daysSince == null ? '—' : daysSince === 0 ? 'Today' : `${daysSince}d ago`} hint={last ? formatDate(last.createdAt) : undefined} />
        <Kpi label="Returned" value={units ? `${Math.round((returned / units) * 100)}%` : '—'} hint={`${plural(returned, 'item')} of ${units}${refused ? ` · ${plural(refused, 'parcel')} refused` : ''}`} />
      </section>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          <Card title="Segment" note={segment.rule}>
            <p className="text-[13px] leading-relaxed">
              <span className="text-graphite">Suggested next step: </span>
              {segment.action}
            </p>
            {favCategory || favSize || favPayment ? (
              <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-hairline pt-4 text-[13px]">
                {favCategory ? (
                  <div className="flex gap-2">
                    <dt className="text-graphite">Usually buys</dt>
                    <dd>{favCategory}</dd>
                  </div>
                ) : null}
                {favSize ? (
                  <div className="flex gap-2">
                    <dt className="text-graphite">Size</dt>
                    <dd>{favSize}</dd>
                  </div>
                ) : null}
                {favPayment ? (
                  <div className="flex gap-2">
                    <dt className="text-graphite">Pays by</dt>
                    <dd>{PAYMENT_LABELS[favPayment as PaymentType] ?? favPayment}</dd>
                  </div>
                ) : null}
                {reviews ? (
                  <div className="flex gap-2">
                    <dt className="text-graphite">Reviews</dt>
                    <dd>{reviews}</dd>
                  </div>
                ) : null}
                {wishlist ? (
                  <div className="flex gap-2">
                    <dt className="text-graphite">Wishlist</dt>
                    <dd>{plural(wishlist, 'piece')}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </Card>

          <Card title={`Orders · ${contact.orders.length}`} pad={false}>
            {contact.orders.length ? (
              <>
              <ul className="md:hidden">
                {contact.orders.slice(0, 20).map((o) => (
                  <li key={o.id} className="relative flex flex-col gap-1.5 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <Link href={`/admin/orders/${o.number}`} className="tabular text-[14px] font-medium after:absolute after:inset-0">
                        {o.number}
                      </Link>
                      <span className="tabular text-[14px]">{formatMoney(o.total - o.refundedTotal)}</span>
                    </div>
                    <span className="text-[12px] text-graphite">
                      {formatDate(o.createdAt)} ·{' '}
                      {plural(
                        o.items.reduce((n, i) => n + i.quantity, 0),
                        'item',
                      )}{' '}
                      · {PAYMENT_LABELS[o.paymentType as PaymentType] ?? o.paymentType}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <Chip tone={PAYMENT_STATUS[o.paymentStatus]?.tone ?? 'neutral'}>{PAYMENT_STATUS[o.paymentStatus]?.label ?? o.paymentStatus}</Chip>
                      <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="overflow-x-auto max-md:hidden">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Order</th>
                      <th scope="col">Placed</th>
                      <th scope="col">Payment</th>
                      <th scope="col">Fulfilment</th>
                      <th scope="col" className="num">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {contact.orders.slice(0, 20).map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline hover:underline-offset-4">
                            {o.number}
                          </Link>
                          <span className="block text-[12px] text-graphite">
                            {plural(
                              o.items.reduce((n, i) => n + i.quantity, 0),
                              'item',
                            )}{' '}
                            · {o.shipRegion}
                          </span>
                        </td>
                        <td className="text-graphite">{formatDate(o.createdAt)}</td>
                        <td>
                          <span className="flex flex-col items-start gap-1">
                            <Chip tone={PAYMENT_STATUS[o.paymentStatus]?.tone ?? 'neutral'}>{PAYMENT_STATUS[o.paymentStatus]?.label ?? o.paymentStatus}</Chip>
                            <span className="text-[12px] text-graphite">{PAYMENT_LABELS[o.paymentType as PaymentType] ?? o.paymentType}</span>
                          </span>
                        </td>
                        <td>
                          <Chip tone={ORDER_STATUS[o.status]?.tone ?? 'neutral'}>{ORDER_STATUS[o.status]?.label ?? o.status}</Chip>
                        </td>
                        <td className="num">{formatMoney(o.total - o.refundedTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              <p className="px-6 py-8 text-[13px] text-graphite">No orders yet.</p>
            )}
          </Card>

          <Card title="Activity" note="Calls, messages, visits and notes. Only your team can see these.">
            <ActivityForm contactId={contact.id} />
            {contact.activities.length ? (
              <ol className="mt-6 flex flex-col">
                {contact.activities.map((a, i) => (
                  <li key={a.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < contact.activities.length - 1 ? <span aria-hidden="true" className="absolute top-3 bottom-0 left-[4px] w-px bg-panel" /> : null}
                    <span aria-hidden="true" className={cn('relative mt-[5px] h-[9px] w-[9px] shrink-0 rounded-full', a.kind === 'note' ? 'border border-ink bg-paper' : 'bg-ink')} />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-[12px] font-medium">{ACTIVITY_LABELS[a.kind as ActivityKind] ?? a.kind}</span>
                      <p className="text-[13px] leading-[1.5] whitespace-pre-line">{a.body}</p>
                      <span className="text-[12px] text-graphite">
                        {a.author} · {dt.format(a.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-5 text-[13px] text-graphite">Nothing logged yet.</p>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <Card title="Follow-ups">
            {contact.tasks.length ? (
              <ul className="-mt-3 mb-4 divide-y divide-hairline">
                {contact.tasks.map((t) => (
                  <TaskItem
                    key={t.id}
                    id={t.id}
                    title={t.title}
                    due={dhakaDayNumber(t.dueAt) === today ? 'Today' : formatDay(t.dueAt)}
                    overdue={dhakaDayNumber(t.dueAt) < today}
                    done={t.done}
                    assignee={t.assignee}
                  />
                ))}
              </ul>
            ) : null}
            <TaskForm contactId={contact.id} defaultDue={tomorrow} staff={staffNames} me={admin.name} />
          </Card>

          <Card title="Details">
            <div className="mb-5 flex flex-col gap-1.5 text-[13px]">
              <a href={`mailto:${contact.email}`} className="break-all hover:underline hover:underline-offset-4">
                {contact.email}
              </a>
              {contact.phone ? <span className="tabular">{formatBdMobile(contact.phone)}</span> : null}
              {contact.user?.addresses[0] ? (
                <address className="mt-2 text-[12px] leading-[1.6] text-graphite not-italic">
                  {contact.user.addresses[0].line1}
                  {contact.user.addresses[0].line2 ? `, ${contact.user.addresses[0].line2}` : ''}
                  <br />
                  {contact.user.addresses[0].city}, {contact.user.addresses[0].region}
                </address>
              ) : last ? (
                <address className="mt-2 text-[12px] leading-[1.6] text-graphite not-italic">
                  Last delivered to {last.shipCity}, {last.shipRegion}
                </address>
              ) : null}
              <span className="mt-2 text-[12px] text-graphite">Updated {formatWhen(contact.updatedAt)}</span>
            </div>
            <ContactForm
              contactId={contact.id}
              staff={staffNames}
              contact={{
                name: contact.name,
                phone: contact.phone ? formatBdMobile(contact.phone) : '',
                district: contact.district,
                owner: contact.owner,
                tags: contact.tags,
                emailOptIn: contact.emailOptIn,
                smsOptIn: contact.smsOptIn,
              }}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
