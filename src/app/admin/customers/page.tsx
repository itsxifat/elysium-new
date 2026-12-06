import { Prisma } from '@prisma/client';
import Link from 'next/link';
import { Empty, Kpi, PageHeader, Pager, Tabs } from '@/components/admin/ui';
import { DownloadIcon, PhoneIcon, SearchIcon, WhatsAppIcon } from '@/components/icons';
import { Chip } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { formatBdMobile, whatsappLink } from '@/lib/bd';
import { SEGMENTS, SEGMENT_LABEL, contactStatsSql, isSegment, tagList, type SegmentId } from '@/lib/crm';
import { db } from '@/lib/db';
import { formatMoney, formatTaka } from '@/lib/money';
import { formatDate, initials } from '@/lib/utils';

export const metadata = { title: 'Contacts' };

const PER_PAGE = 40;
const SORTS = [
  { id: 'spend', label: 'Highest spend', sql: Prisma.sql`s.spend DESC, c."createdAt" DESC` },
  { id: 'recent', label: 'Most recent order', sql: Prisma.sql`s.last_order DESC NULLS LAST` },
  { id: 'orders', label: 'Most orders', sql: Prisma.sql`s.orders DESC, s.spend DESC` },
  { id: 'newest', label: 'Newest contacts', sql: Prisma.sql`c."createdAt" DESC` },
  { id: 'activity', label: 'Recently updated', sql: Prisma.sql`c."updatedAt" DESC` },
] as const;

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  district: string;
  tags: string;
  emailOptIn: boolean;
  smsOptIn: boolean;
  orders: number;
  spend: number;
  last_order: Date | null;
  segment: SegmentId;
};
type Props = { searchParams: Promise<{ segment?: string; q?: string; tag?: string; sort?: string; page?: string }> };

const SEGMENT_TONE: Record<SegmentId, 'positive' | 'attention' | 'critical' | 'neutral' | 'outline'> = {
  champion: 'positive',
  loyal: 'positive',
  promising: 'neutral',
  new: 'neutral',
  at_risk: 'attention',
  one_time: 'outline',
  lapsed: 'outline',
  lead: 'outline',
};

export default async function ContactsPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const segment = isSegment(sp.segment) ? sp.segment : null;
  const sort = SORTS.find((s) => s.id === sp.sort) ?? SORTS[0];
  const q = (sp.q ?? '').trim().slice(0, 80);
  const tag = (sp.tag ?? '').trim().toLowerCase().slice(0, 24);
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1));
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const digits = q.replace(/\D/g, '').replace(/^(?:88)?0/, '');
  const filters = [
    q ? Prisma.sql`(c."name" ILIKE ${like} OR c."email" ILIKE ${like} ${digits.length >= 5 ? Prisma.sql`OR c."phone" LIKE ${`%${digits}%`}` : Prisma.empty})` : null,
    tag ? Prisma.sql`(',' || c."tags" || ',') LIKE ${`%,${tag},%`}` : null,
  ].filter((x): x is Prisma.Sql => x != null);
  const where = filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty;
  const stats = contactStatsSql();
  const segWhere = segment ? Prisma.sql`${filters.length ? Prisma.sql`AND` : Prisma.sql`WHERE`} s.segment = ${segment}` : Prisma.empty;

  const [rows, counts, totals, tags] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT c."id", c."name", c."email", c."phone", c."district", c."tags", c."emailOptIn", c."smsOptIn",
             s.orders, s.spend, s.last_order, s.segment
      FROM "Contact" c JOIN (${stats}) s ON s."id" = c."id"
      ${where} ${segWhere}
      ORDER BY ${sort.sql} LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`,
    db.$queryRaw<{ segment: SegmentId; n: number }[]>`
      SELECT s.segment, COUNT(*)::int AS n FROM "Contact" c JOIN (${stats}) s ON s."id" = c."id" ${where} GROUP BY 1`,
    db.$queryRaw<{ contacts: number; customers: number; repeaters: number; spend: number; email: number; sms: number }[]>`
      SELECT COUNT(*)::int AS contacts, COUNT(*) FILTER (WHERE s.orders > 0)::int AS customers, COUNT(*) FILTER (WHERE s.orders > 1)::int AS repeaters,
             COALESCE(SUM(s.spend), 0)::float8 AS spend, COUNT(*) FILTER (WHERE c."emailOptIn")::int AS email, COUNT(*) FILTER (WHERE c."smsOptIn")::int AS sms
      FROM "Contact" c JOIN (${stats}) s ON s."id" = c."id"`,
    db.$queryRaw<{ tag: string; n: number }[]>`
      SELECT t AS tag, COUNT(*)::int AS n FROM "Contact", unnest(string_to_array(NULLIF("tags", ''), ',')) t GROUP BY 1 ORDER BY 2 DESC LIMIT 30`,
  ]);

  const countBy = Object.fromEntries(counts.map((c) => [c.segment, c.n])) as Partial<Record<SegmentId, number>>;
  const all = counts.reduce((s, c) => s + c.n, 0);
  const total = segment ? (countBy[segment] ?? 0) : all;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const t = totals[0]!;
  const link = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { segment: segment ?? undefined, q: q || undefined, tag: tag || undefined, sort: sort.id === 'spend' ? undefined : sort.id, ...over };
    for (const [k, v] of Object.entries(merged)) if (v != null && v !== '' && !(k === 'page' && String(v) === '1')) p.set(k, String(v));
    const s = p.toString();
    return `/admin/customers${s ? `?${s}` : ''}`;
  };
  const exportQuery = new URLSearchParams({ ...(segment ? { segment } : {}), ...(tag ? { tag } : {}) }).toString();
  const current = segment ? SEGMENTS.find((s) => s.id === segment)! : null;

  return (
    <>
      <PageHeader
        title="Contacts"
        note="Everyone who has ordered, registered or subscribed, with their segment, consent and history."
        actions={
          <>
            <a href={`/admin/customers/export?channel=email${exportQuery ? `&${exportQuery}` : ''}`} className="btn btn-secondary h-10 text-[12px]">
              <DownloadIcon />
              Email list
            </a>
            <a href={`/admin/customers/export?channel=sms${exportQuery ? `&${exportQuery}` : ''}`} className="btn btn-secondary h-10 text-[12px]">
              <DownloadIcon />
              SMS list
            </a>
          </>
        }
      />

      <section aria-label="Contact summary" className="grid grid-cols-[repeat(auto-fit,minmax(min(190px,100%),1fr))] gap-4 max-md:grid-cols-2 max-md:gap-3">
        <Kpi label="Contacts" value={t.contacts.toLocaleString('en-IN')} hint={`${t.customers.toLocaleString('en-IN')} have ordered`} />
        <Kpi label="Repeat customers" value={t.customers ? `${((t.repeaters / t.customers) * 100).toFixed(1)}%` : '—'} hint={`${t.repeaters.toLocaleString('en-IN')} ordered twice or more`} />
        <Kpi label="Average lifetime value" value={formatTaka(t.customers ? t.spend / t.customers : 0)} hint="Net spend per customer" />
        <Kpi label="Marketing consent" value={`${t.contacts ? Math.round((t.email / t.contacts) * 100) : 0}% email`} hint={`${t.contacts ? Math.round((t.sms / t.contacts) * 100) : 0}% SMS · exports include only opted-in contacts`} />
      </section>

      <section className="card min-w-0" aria-label="Contact list">
        <Tabs
          items={[
            { href: link({ segment: undefined, page: 1 }), label: 'All', count: all, current: !segment },
            ...SEGMENTS.map((s) => ({ href: link({ segment: s.id, page: 1 }), label: s.label, count: countBy[s.id] ?? 0, current: s.id === segment })),
          ]}
        />
        {current ? (
          <p className="border-b border-panel bg-faint px-6 py-3 text-[12px] leading-relaxed text-body">
            <span className="font-medium">{current.rule}.</span> <span className="text-graphite">Suggested: {current.action}</span>
          </p>
        ) : null}
        <form role="search" className="flex flex-wrap items-center gap-3 border-b border-panel px-6 py-3 max-md:gap-2.5 max-md:px-[18px]">
          {segment ? <input type="hidden" name="segment" value={segment} /> : null}
          <div className="relative max-w-[340px] flex-[1_1_200px] max-md:max-w-none max-md:basis-full">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-graphite" size={14} />
            <label htmlFor="ct-q" className="sr-only">
              Search contacts
            </label>
            <input id="ct-q" name="q" type="search" defaultValue={q} placeholder="Name, email or mobile" className="field field-sm h-10 pl-9 text-[13px] max-md:text-[16px]" />
          </div>
          <label htmlFor="ct-tag" className="sr-only">
            Tag
          </label>
          <select id="ct-tag" name="tag" defaultValue={tag} className="field field-sm h-10 w-auto text-[13px] max-md:w-auto max-md:min-w-0 max-md:flex-1">
            <option value="">Any tag</option>
            {tags.map((x) => (
              <option key={x.tag} value={x.tag}>
                {x.tag} ({x.n})
              </option>
            ))}
          </select>
          <label htmlFor="ct-sort" className="sr-only">
            Sort
          </label>
          <select id="ct-sort" name="sort" defaultValue={sort.id} className="field field-sm h-10 w-auto text-[13px] max-md:w-auto max-md:min-w-0 max-md:flex-1">
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-secondary btn-sm">
            Apply
          </button>
        </form>
        {rows.length ? (
          <>
          {/* Phones: a card per contact, with call and WhatsApp a thumb away for follow-ups. */}
          <ul className="md:hidden">
            {rows.map((r) => {
              const wa = r.phone ? whatsappLink(r.phone) : null;
              return (
                <li key={r.id} className="relative flex items-start gap-3 border-b border-[#f3f1ed] px-[18px] py-3.5 last:border-b-0">
                  <span aria-hidden="true" className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mist text-[11px] font-semibold">
                    {initials(r.name || r.email)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <Link href={`/admin/customers/${r.id}`} className="truncate text-[14px] font-medium after:absolute after:inset-0">
                        {r.name || r.email}
                      </Link>
                      <span className="tabular shrink-0 text-[14px] font-medium">{formatMoney(Math.round(r.spend))}</span>
                    </div>
                    <span className="truncate text-[12px] text-graphite">
                      {[r.district, `${r.orders} ${r.orders === 1 ? 'order' : 'orders'}`, r.last_order ? `last ${formatDate(r.last_order)}` : null].filter(Boolean).join(' · ')}
                    </span>
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <Chip tone={SEGMENT_TONE[r.segment]}>{SEGMENT_LABEL[r.segment]}</Chip>
                      {r.phone ? (
                        <span className="relative z-10 flex gap-1.5">
                          <a href={`tel:${r.phone}`} aria-label={`Call ${r.name || 'contact'}`} className="grid h-10 w-10 place-items-center rounded-full bg-bone">
                            <PhoneIcon />
                          </a>
                          {wa ? (
                            <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${r.name || 'contact'}`} className="grid h-10 w-10 place-items-center rounded-full bg-bone">
                              <WhatsAppIcon />
                            </a>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="overflow-x-auto max-md:hidden">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Contact</th>
                  <th scope="col">Mobile</th>
                  <th scope="col">District</th>
                  <th scope="col">Segment</th>
                  <th scope="col" className="num">
                    Orders
                  </th>
                  <th scope="col" className="num">
                    Spend
                  </th>
                  <th scope="col">Last order</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const wa = r.phone ? whatsappLink(r.phone) : null;
                  return (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/admin/customers/${r.id}`} className="flex items-center gap-3">
                          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mist text-[11px] font-semibold">
                            {initials(r.name || r.email)}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium hover:underline hover:underline-offset-4">{r.name || r.email}</span>
                            <span className="truncate text-[12px] text-graphite">
                              {r.email}
                              {tagList(r.tags).length ? ` · ${tagList(r.tags).join(', ')}` : ''}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        {r.phone ? (
                          <span className="flex items-center gap-2">
                            <a href={`tel:${r.phone}`} className="tabular hover:underline hover:underline-offset-4">
                              {formatBdMobile(r.phone)}
                            </a>
                            {wa ? (
                              <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${r.name || 'contact'}`} className="text-graphite hover:text-ink">
                                <WhatsAppIcon />
                              </a>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-graphite">—</span>
                        )}
                      </td>
                      <td>{r.district || <span className="text-graphite">—</span>}</td>
                      <td>
                        <Chip tone={SEGMENT_TONE[r.segment]}>{SEGMENT_LABEL[r.segment]}</Chip>
                      </td>
                      <td className="num">{r.orders}</td>
                      <td className="num">{formatMoney(Math.round(r.spend))}</td>
                      <td className="text-graphite">{r.last_order ? formatDate(r.last_order) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <Empty>{q || tag ? 'No contacts match.' : 'No contacts in this segment yet.'}</Empty>
        )}
        <Pager page={page} pages={pages} href={(p) => link({ page: p })} />
      </section>
    </>
  );
}
