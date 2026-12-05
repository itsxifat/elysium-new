import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from '@/components/icons';
import { AddressForm } from '@/components/store/AccountForms';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';

export const metadata = { title: 'Edit address' };

export default async function EditAddressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser('/account/addresses');
  const address = await db.address.findFirst({ where: { id, userId: user.id } });
  if (!address) notFound();
  return (
    <div className="flex flex-col gap-8">
      <Link href="/account/addresses" className="link-u inline-flex min-h-8 items-center gap-2.5 self-start text-[13px] font-medium">
        <ArrowLeft />
        Addresses
      </Link>
      <h1 className="text-[22px] tracking-[-0.02em]">Edit address</h1>
      <AddressForm address={address} />
    </div>
  );
}
