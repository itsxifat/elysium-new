import { HeroSlidesEditor } from '@/components/admin/HeroSlidesEditor';
import { SettingsForm } from '@/components/admin/SettingsForm';
import { PageHeader } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth';
import { getAllHeroSlides } from '@/lib/hero';
import { getSettingsFresh } from '@/lib/settings';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireAdmin();
  const [s, slides] = await Promise.all([getSettingsFresh(), getAllHeroSlides()]);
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
          lookbookImage: s.lookbookImage,
          womenImage: s.womenImage,
          menImage: s.menImage,
        }}
      />
      <HeroSlidesEditor
        slides={slides.map((h) => ({ id: h.id, eyebrow: h.eyebrow, title: h.title, body: h.body, ctaLabel: h.ctaLabel, ctaHref: h.ctaHref, image: h.image, mobileImage: h.mobileImage, active: h.active }))}
      />
    </>
  );
}
