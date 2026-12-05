import Link from 'next/link';
import { TaskForm, TaskItem } from '@/components/admin/CrmForms';
import { Card, PageHeader } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { dhakaDayNumber, formatDay, startOfDhakaDay } from '@/lib/utils';

export const metadata = { title: 'Follow-ups' };

type Props = { searchParams: Promise<{ who?: string }> };

export default async function TasksPage({ searchParams }: Props) {
  const admin = await requireAdmin();
  const { who } = await searchParams;
  const mine = who !== 'all';
  const [open, done, staff] = await Promise.all([
    db.crmTask.findMany({
      where: { done: false, ...(mine ? { assignee: admin.name } : {}) },
      orderBy: { dueAt: 'asc' },
      take: 200,
      include: { contact: { select: { id: true, name: true, email: true } } },
    }),
    db.crmTask.findMany({
      where: { done: true, doneAt: { gte: new Date(Date.now() - 14 * 86_400_000) }, ...(mine ? { assignee: admin.name } : {}) },
      orderBy: { doneAt: 'desc' },
      take: 30,
      include: { contact: { select: { id: true, name: true, email: true } } },
    }),
    db.user.findMany({ where: { role: 'admin' }, select: { name: true }, orderBy: { name: 'asc' } }),
  ]);
  const today = dhakaDayNumber(new Date());
  const groups = [
    { id: 'overdue', title: 'Overdue', items: open.filter((t) => dhakaDayNumber(t.dueAt) < today) },
    { id: 'today', title: 'Today', items: open.filter((t) => dhakaDayNumber(t.dueAt) === today) },
    { id: 'week', title: 'Next 7 days', items: open.filter((t) => dhakaDayNumber(t.dueAt) > today && dhakaDayNumber(t.dueAt) <= today + 7) },
    { id: 'later', title: 'Later', items: open.filter((t) => dhakaDayNumber(t.dueAt) > today + 7) },
  ];
  const tomorrow = new Date(startOfDhakaDay(new Date()).getTime() + 86_400_000 + 6 * 3_600_000).toISOString().slice(0, 10);
  const contactLink = (c: { id: string; name: string; email: string } | null) =>
    c ? (
      <Link href={`/admin/customers/${c.id}`} className="underline underline-offset-2 hover:text-ink">
        {c.name || c.email}
      </Link>
    ) : undefined;

  return (
    <>
      <PageHeader
        title="Follow-ups"
        note={`${open.length} open${groups[0]!.items.length ? ` · ${groups[0]!.items.length} overdue` : ''}`}
        actions={
          <div role="group" aria-label="Whose follow-ups" className="flex gap-0.5 rounded-full bg-paper p-1 shadow-[var(--shadow-card)]">
            {[
              { id: 'mine', label: 'Mine', href: '/admin/tasks' },
              { id: 'all', label: 'Everyone’s', href: '/admin/tasks?who=all' },
            ].map((x) => (
              <Link
                key={x.id}
                href={x.href}
                aria-current={(x.id === 'mine') === mine ? 'true' : undefined}
                className={`flex h-[32px] items-center rounded-full px-3.5 text-[12px] font-medium ${(x.id === 'mine') === mine ? 'bg-ink text-paper' : 'hover:bg-bone'}`}
              >
                {x.label}
              </Link>
            ))}
          </div>
        }
      />
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
          {open.length ? (
            groups
              .filter((g) => g.items.length)
              .map((g) => (
                <Card key={g.id} title={`${g.title} · ${g.items.length}`}>
                  <ul className="-my-3 divide-y divide-hairline">
                    {g.items.map((t) => (
                      <TaskItem
                        key={t.id}
                        id={t.id}
                        title={t.title}
                        due={dhakaDayNumber(t.dueAt) === today ? 'Today' : formatDay(t.dueAt)}
                        overdue={dhakaDayNumber(t.dueAt) < today}
                        done={false}
                        assignee={mine ? '' : t.assignee}
                        contact={contactLink(t.contact)}
                      />
                    ))}
                  </ul>
                </Card>
              ))
          ) : (
            <Card>
              <p className="py-6 text-center text-[13px] text-graphite">No open follow-ups. Add one here or from a contact’s page.</p>
            </Card>
          )}
          {done.length ? (
            <Card title="Done in the last 14 days">
              <ul className="-my-3 divide-y divide-hairline">
                {done.map((t) => (
                  <TaskItem key={t.id} id={t.id} title={t.title} due={formatDay(t.dueAt)} overdue={false} done assignee={mine ? '' : t.assignee} contact={contactLink(t.contact)} />
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
        <Card title="New follow-up" note="For a specific customer, add it from their contact page." className="flex-[1_1_300px]">
          <TaskForm contactId={null} defaultDue={tomorrow} staff={staff.map((s) => s.name)} me={admin.name} />
        </Card>
      </div>
    </>
  );
}
