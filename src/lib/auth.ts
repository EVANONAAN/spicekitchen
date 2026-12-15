import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { StaffRole } from './types';

export const STAFF_COOKIE_NAME = 'sk_staff_session';

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    'spice-kitchen-local-staff-secret-v1'
  );
}

function pinDigest(pin: string): string {
  return createHmac('sha256', getSigningSecret())
    .update(`pin:${pin}`)
    .digest('hex')
    .slice(0, 16);
}

function signPayload(payloadB64: string): string {
  return createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createRoleSessionToken(pin: string, role: StaffRole): string {
  const payload = {
    role,
    pv: pinDigest(pin),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function createStaffSessionToken(staffPin: string): string {
  return createRoleSessionToken(staffPin, 'staff');
}

export function verifyRoleSessionToken(
  token: string | undefined,
  staffPin: string,
  ownerPin: string
): StaffRole | null {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      pv?: string;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (parsed.role === 'owner' && parsed.pv === pinDigest(ownerPin)) {
      return 'owner';
    }
    if (parsed.role === 'staff' && parsed.pv === pinDigest(staffPin)) {
      return 'staff';
    }
    return null;
  } catch {
    return null;
  }
}

export function verifyStaffSessionToken(
  token: string | undefined,
  staffPin: string,
  ownerPin = staffPin
): boolean {
  return verifyRoleSessionToken(token, staffPin, ownerPin) !== null;
}

export function parseCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function getAuthorizedRole(
  req: Request,
  staffPin: string,
  ownerPin: string,
  requirePin: boolean
): StaffRole | null {
  if (!requirePin) return 'owner';
  const token = parseCookie(req.headers.get('cookie'), STAFF_COOKIE_NAME);
  const roleFromCookie = verifyRoleSessionToken(token, staffPin, ownerPin);
  if (roleFromCookie) return roleFromCookie;

  const headerPin = req.headers.get('x-staff-pin')?.trim();
  if (headerPin) {
    if (headerPin === ownerPin) return 'owner';
    if (headerPin === staffPin) return 'staff';
  }
  return null;
}

export function isStaffAuthorized(
  req: Request,
  staffPin: string,
  requirePin: boolean,
  ownerPin = staffPin
): boolean {
  return getAuthorizedRole(req, staffPin, ownerPin, requirePin) !== null;
}

export function isOwnerAuthorized(
  req: Request,
  staffPin: string,
  ownerPin: string,
  requirePin: boolean
): boolean {
  return getAuthorizedRole(req, staffPin, ownerPin, requirePin) === 'owner';
}

export function requireRoleResponse(
  req: Request,
  settings: { staffPin: string; ownerPin: string; requirePin: boolean },
  requiredRole: StaffRole
): NextResponse | null {
  const role = getAuthorizedRole(
    req,
    settings.staffPin,
    settings.ownerPin,
    settings.requirePin
  );
  if (role === null) {
    return NextResponse.json(
      { error: 'Staff authentication required' },
      { status: 401 }
    );
  }
  if (requiredRole === 'owner' && role !== 'owner') {
    return NextResponse.json(
      { error: 'Owner Admin PIN required' },
      { status: 403 }
    );
  }
  return null;
}
