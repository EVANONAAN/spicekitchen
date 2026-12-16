import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { getSettings, recordKhataPayment } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as { phone?: string; amount?: number };
    if (!body.phone?.trim() || Number(body.amount ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'phone and positive amount are required' },
        { status: 400 }
      );
    }

    const customer = await recordKhataPayment(body.phone, Number(body.amount));
    if (!customer) {
      return NextResponse.json({ error: 'Khata customer not found' }, { status: 404 });
    }
    return NextResponse.json({ customer });
  } catch (error) {
    console.error('POST /api/khata error:', error);
    return NextResponse.json({ error: 'Failed to settle Khata payment' }, { status: 500 });
  }
}
