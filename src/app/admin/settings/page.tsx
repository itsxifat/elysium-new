import { SettingsForm } from '@/components/admin/SettingsForm';
import { PageHeader } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth';
import { getSettingsFresh } from '@/lib/settings';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireAdmin();
  const s = await getSettingsFresh();
  return (
    <>
      <PageHeader title="Settings" note="Store details, homepage, delivery, payments, VAT and returns." />
      <SettingsForm
        settings={{
          storeName: s.storeName,
          careEmail: s.careEmail,
          carePhone: s.carePhone,
          careHours: s.careHours,
          freeShippingThreshold: s.freeShippingThreshold,
          dhakaRate: s.dhakaRate,
          outsideDhakaRate: s.outsideDhakaRate,
          expressRate: s.expressRate,
          vatRateBps: s.vatRateBps,
          vatNumber: s.vatNumber,
          codEnabled: s.codEnabled,
          codMaxTotal: s.codMaxTotal,
          bkashEnabled: s.bkashEnabled,
          nagadEnabled: s.nagadEnabled,
          cardEnabled: s.cardEnabled,
          returnWindowDays: s.returnWindowDays,
          announcement: s.announcement,
          heroEyebrow: s.heroEyebrow,
          heroTitle: s.heroTitle,
          heroCtaLabel: s.heroCtaLabel,
          heroCtaHref: s.heroCtaHref,
          heroImage: s.heroImage,
          lookbookImage: s.lookbookImage,
          womenImage: s.womenImage,
          menImage: s.menImage,
        }}
      />
    </>
  );
}
