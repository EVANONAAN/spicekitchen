import { NextResponse } from 'next/server';
import { getSettings } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { pin?: string };
    const settings = await getSettings();
    if (!settings.requirePin) {
      return NextResponse.json({ ok: true });
    }
    const valid = (body.pin ?? '').trim() === settings.staffPin;
    if (!valid) {
      return NextResponse.json({ ok: false, error: 'Incorrect PIN' }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('POST /api/auth/pin error:', error);
    return NextResponse.json({ ok: false, error: 'Failed to verify PIN' }, { status: 500 });
  }
}
