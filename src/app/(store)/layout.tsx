import { SiteFooter } from '@/components/store/SiteFooter';
import { SiteHeader } from '@/components/store/SiteHeader';
import { Toaster } from '@/components/store/Toaster';
import { Tracker } from '@/components/store/Tracker';
import { getSettings } from '@/lib/settings';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader announcement={settings.announcement} />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter />
      <Toaster />
      <Tracker />
    </>
  );
}
