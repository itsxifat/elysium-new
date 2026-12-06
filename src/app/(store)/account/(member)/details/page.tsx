import { DetailsForm, PasswordForm } from '@/components/store/AccountForms';
import { requireUser } from '@/lib/auth';

export const metadata = { title: 'Details & preferences' };

export default async function DetailsPage() {
  const user = await requireUser('/account/details');
  return (
    <div className="flex flex-col gap-10 md:gap-14">
      <section aria-labelledby="details-title" className="flex flex-col gap-6">
        <h1 id="details-title" className="text-[22px] tracking-[-0.02em]">
          Details &amp; preferences
        </h1>
        <DetailsForm name={user.name} email={user.email} newsletter={user.newsletter} />
      </section>
      <section aria-labelledby="password-title" className="flex flex-col gap-6 border-t border-hairline pt-10">
        <h2 id="password-title" className="text-[18px] tracking-[-0.015em]">
          Password
        </h2>
        <PasswordForm />
      </section>
    </div>
  );
}
