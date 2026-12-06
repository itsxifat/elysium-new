import Link from 'next/link';
import { AddressActions } from '@/components/store/AccountForms';
import { Chip } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const metadata = { title: 'Addresses' };

export default async function AddressesPage() {
  const user = await requireUser('/account/addresses');
  const addresses = await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
  return (
    <section aria-labelledby="addr-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 id="addr-title" className="text-[22px] tracking-[-0.02em]">
          Addresses
        </h1>
        {addresses.length < 10 ? (
          <Link href="/account/addresses/new" className="btn btn-secondary">
            Add an address
          </Link>
        ) : null}
      </div>
      {addresses.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex flex-col justify-between gap-4 rounded-card bg-bone p-5 md:p-6">
              <div className="flex flex-col gap-3">
                {a.isDefault ? <Chip tone="ink" className="self-start">Default</Chip> : null}
                <p className="text-[14px] leading-relaxed text-body">
                  <span className="font-medium text-ink">{a.name}</span>
                  <br />
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ''}
                  <br />
                  {a.city}, {a.region} {a.postcode}
                  <br />
                  {a.country}
                  {a.phone ? (
                    <>
                      <br />
                      {a.phone}
                    </>
                  ) : null}
                </p>
              </div>
              <div className="flex items-center gap-5">
                <Link href={`/account/addresses/${a.id}`} className="min-h-11 content-center text-[12px] underline underline-offset-4">
                  Edit
                </Link>
                <AddressActions id={a.id} isDefault={a.isDefault} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-card bg-bone p-6 md:p-8">
          <p className="text-[15px]">No saved addresses yet.</p>
          <p className="text-[13px] text-graphite">Save one for one-step checkout.</p>
        </div>
      )}
    </section>
  );
}
