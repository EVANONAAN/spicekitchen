import { NextResponse } from 'next/server';
import {
  createRoleSessionToken,
  getAuthorizedRole,
  STAFF_COOKIE_NAME,
} from '@/lib/auth';
import { getSettings } from '@/lib/db';
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  isRateLimited,
} from '@/lib/rate-limit';
import type { StaffRole } from '@/lib/types';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const role = getAuthorizedRole(
      req,
      settings.staffPin,
      settings.ownerPin,
      settings.requirePin
    );
    return NextResponse.json(
      {
        authenticated: role !== null,
        role,
        requirePin: settings.requirePin,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/auth/pin error:', error);
    return NextResponse.json({ authenticated: false, role: null }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const failKey = `pin-fail:${ip}`;
    if (isRateLimited(failKey, 5, 5 * 60_000)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Too many failed PIN attempts. Please wait 5 minutes and try again.',
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { pin?: string; requiredRole?: StaffRole };
    const settings = await getSettings();
    const enteredPin = (body.pin ?? '').trim();
    const requiredRole: StaffRole = body.requiredRole === 'owner' ? 'owner' : 'staff';

    let matchedRole: StaffRole | null = null;
    if (!settings.requirePin) {
      matchedRole = 'owner';
    } else if (enteredPin === settings.ownerPin) {
      matchedRole = 'owner';
    } else if (enteredPin === settings.staffPin) {
      if (requiredRole === 'owner' && settings.ownerPin !== settings.staffPin) {
        checkRateLimit(failKey, 5, 5 * 60_000);
        return NextResponse.json(
          {
            ok: false,
            error: 'Owner Admin PIN required for Admin Panel access.',
          },
          { status: 403 }
        );
      }
      matchedRole = 'staff';
    }

    if (!matchedRole) {
      checkRateLimit(failKey, 5, 5 * 60_000);
      return NextResponse.json({ ok: false, error: 'Incorrect PIN' }, { status: 401 });
    }

    clearRateLimit(failKey);

    const pinUsed = matchedRole === 'owner' ? settings.ownerPin : settings.staffPin;
    const token = createRoleSessionToken(pinUsed, matchedRole);
    const res = NextResponse.json({ ok: true, role: matchedRole });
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
