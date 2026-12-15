import { Suspense } from 'react';
import { connection } from 'next/server';
import { getSettings, listMenuItems } from '@/lib/db';
import { WebsiteView } from '@/components/WebsiteView';

async function LiveWebsiteContent() {
  await connection();
  const [menu, settings] = await Promise.all([listMenuItems(), getSettings()]);
  const { staffPin, ownerPin, ...safeRest } = settings;
  const publicSettings = {
    ...safeRest,
    gstRate: 0,
    hasStaffPin: Boolean(staffPin),
    hasOwnerPin: Boolean(ownerPin),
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
