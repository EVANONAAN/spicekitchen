import { NextResponse } from 'next/server';
import { getSettings, updateSettings } from '@/lib/db';
import type { ShopSettings } from '@/lib/types';

function sanitizePublicSettings(settings: ShopSettings) {
  return {
    shopName: settings.shopName,
    tagline: settings.tagline,
    address: settings.address,
    phone: settings.phone,
    openHours: settings.openHours,
    gstRate: settings.gstRate,
    gstin: settings.gstin,
    upiId: settings.upiId,
    heroBanner: settings.heroBanner,
    voiceEnabled: settings.voiceEnabled,
    voiceTemplate: settings.voiceTemplate,
    voiceRate: settings.voiceRate,
    requirePin: settings.requirePin,
    hasStaffPin: Boolean(settings.staffPin),
  };
}

export async function GET() {
  try {
    const settings = await getSettings();
    return NextResponse.json(
      { settings: sanitizePublicSettings(settings) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/settings error:', error);
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const patch = (await req.json()) as Partial<ShopSettings>;
    const updated = await updateSettings(patch);
    return NextResponse.json({ settings: sanitizePublicSettings(updated) });
  } catch (error) {
    console.error('PATCH /api/settings error:', error);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}
