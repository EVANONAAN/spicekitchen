import { NextResponse } from 'next/server';
import {
  createStaffSessionToken,
  isStaffAuthorized,
  STAFF_COOKIE_NAME,
} from '@/lib/auth';
import { getSettings } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const authenticated = isStaffAuthorized(req, settings.staffPin, settings.requirePin);
    return NextResponse.json(
      { authenticated, requirePin: settings.requirePin },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/auth/pin error:', error);
    return NextResponse.json({ authenticated: false }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { pin?: string };
    const settings = await getSettings();

    if (settings.requirePin && (body.pin ?? '').trim() !== settings.staffPin) {
      return NextResponse.json({ ok: false, error: 'Incorrect PIN' }, { status: 401 });
    }

    const token = createStaffSessionToken(settings.staffPin);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(STAFF_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error('POST /api/auth/pin error:', error);
    return NextResponse.json({ ok: false, error: 'Failed to verify PIN' }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(STAFF_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
