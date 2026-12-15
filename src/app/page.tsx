import { Suspense } from 'react';
import { connection } from 'next/server';
import { getSettings, listMenuItems } from '@/lib/db';
import { WebsiteView } from '@/components/WebsiteView';

async function LiveWebsiteContent() {
  await connection();
  const [menu, settings] = await Promise.all([listMenuItems(), getSettings()]);
  const publicSettings = {
    shopName: settings.shopName,
    tagline: settings.tagline,
    address: settings.address,
    phone: settings.phone,
    openHours: settings.openHours,
    gstRate: settings.gstRate,
    gstin: settings.gstin,
    upiId: settings.upiId,
    googleReviewUrl: settings.googleReviewUrl,
    heroBanner: settings.heroBanner,
    voiceEnabled: settings.voiceEnabled,
    voiceLocale: settings.voiceLocale,
    voiceTemplate: settings.voiceTemplate,
    voiceRate: settings.voiceRate,
    requirePin: settings.requirePin,
    posPresets: settings.posPresets,
    hasStaffPin: Boolean(settings.staffPin),
  };

  return <WebsiteView initialMenu={menu} settings={publicSettings} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FFF8F6] text-sm font-semibold text-[#C30B12]">
          Loading SPICE KITCHEN menu...
        </div>
      }
    >
      <LiveWebsiteContent />
    </Suspense>
  );
}
