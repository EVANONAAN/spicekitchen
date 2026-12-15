import { NextResponse } from 'next/server';
import { isStaffAuthorized } from '@/lib/auth';
import {
  deletePromo,
  getSettings,
  listPromos,
  upsertPromo,
  validatePromoPreview,
} from '@/lib/db';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const validate = searchParams.get('validate');
    if (validate !== null) {
      const subtotal = Number(searchParams.get('subtotal') ?? '0');
      const result = await validatePromoPreview(validate, subtotal);
      return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
    }

    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }
    const promos = await listPromos();
    return NextResponse.json({ promos }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/promos error:', error);
    return NextResponse.json({ error: 'Failed to load promos' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }
    const body = (await req.json()) as {
      code?: string;
      discountType?: 'flat' | 'percent';
      discountValue?: number;
      minOrder?: number;
      active?: boolean;
    };
    if (!body.code?.trim()) {
      return NextResponse.json({ error: 'Promo code is required' }, { status: 400 });
    }
    const promo = await upsertPromo({
      code: body.code,
      discountType: body.discountType,
      discountValue: body.discountValue,
      minOrder: body.minOrder,
      active: body.active,
    });
    return NextResponse.json({ promo }, { status: 201 });
  } catch (error) {
    console.error('POST /api/promos error:', error);
    return NextResponse.json({ error: 'Failed to save promo' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const code = searchParams.get('code');
    if (!code) {
      return NextResponse.json({ error: 'code is required' }, { status: 400 });
    }
    const ok = await deletePromo(code);
    return NextResponse.json({ ok });
  } catch (error) {
    console.error('DELETE /api/promos error:', error);
    return NextResponse.json({ error: 'Failed to delete promo' }, { status: 500 });
  }
}
