import { NextResponse } from 'next/server';
import {
  createRoleSessionToken,
  requireRoleResponse,
  STAFF_COOKIE_NAME,
} from '@/lib/auth';
import { getSettings, updateSettings } from '@/lib/db';
import type { ShopSettings } from '@/lib/types';

function sanitizePublicSettings(settings: ShopSettings) {
  return {
    shopName: settings.shopName,
    tagline: settings.tagline,
    address: settings.address,
    landmark: settings.landmark,
    phone: settings.phone,
    whatsappNumber: settings.whatsappNumber,
    googleMapsUrl: settings.googleMapsUrl,
    fssaiNumber: settings.fssaiNumber,
    openHours: settings.openHours,
    gstRate: 0,
    gstin: settings.gstin,
    upiId: settings.upiId,
    googleReviewUrl: settings.googleReviewUrl,
    heroBanner: settings.heroBanner,
    voiceEnabled: settings.voiceEnabled,
    voiceLocale: settings.voiceLocale,
    voiceTemplate: settings.voiceTemplate,
    voiceRate: settings.voiceRate,
    tamilReceipts: settings.tamilReceipts,
    parcelChargeEnabled: settings.parcelChargeEnabled,
    parcelChargePerOrder: settings.parcelChargePerOrder,
    sectionSchedules: settings.sectionSchedules,
    aggregatorCommissionPct: settings.aggregatorCommissionPct,
    paperWidth: settings.paperWidth,
    receiptCopies: settings.receiptCopies,
    autoPrintKotOnKioskOrder: settings.autoPrintKotOnKioskOrder,
    printerMode: settings.printerMode,
    requirePin: settings.requirePin,
    posPresets: settings.posPresets,
    hasStaffPin: Boolean(settings.staffPin),
    hasOwnerPin: Boolean(settings.ownerPin),
  };
}

export async function GET() {
  try {
    const settings = await getSettings();
    return NextResponse.json(
      { settings: sanitizePublicSettings(settings) },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/settings error:', error);
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const current = await getSettings();
    const denied = requireRoleResponse(req, current, 'owner');
    if (denied) return denied;

    const patch = (await req.json()) as Partial<ShopSettings>;
    const updated = await updateSettings(patch);
    const res = NextResponse.json({ settings: sanitizePublicSettings(updated) });

    if (patch.ownerPin && patch.ownerPin !== current.ownerPin) {
      const token = createRoleSessionToken(updated.ownerPin, 'owner');
      res.cookies.set(STAFF_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return res;
  } catch (error) {
    console.error('PATCH /api/settings error:', error);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}
