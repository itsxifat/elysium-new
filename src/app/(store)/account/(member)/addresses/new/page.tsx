import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import { AddressForm } from '@/components/store/AccountForms';
import { requireUser } from '@/lib/auth';

export const metadata = { title: 'Add an address' };

export default async function NewAddressPage() {
  await requireUser('/account/addresses/new');
  return (
    <div className="flex flex-col gap-8">
      <Link href="/account/addresses" className="link-u inline-flex min-h-8 items-center gap-2.5 self-start text-[13px] font-medium">
        <ArrowLeft />
        Addresses
      </Link>
      <h1 className="text-[22px] tracking-[-0.02em]">Add an address</h1>
      <AddressForm />
    </div>
  );
}
