import { createHmac, timingSafeEqual } from 'node:crypto';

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

export function createStaffSessionToken(staffPin: string): string {
  const payload = {
    role: 'staff',
    pv: pinDigest(staffPin),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyStaffSessionToken(token: string | undefined, staffPin: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return false;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      pv?: string;
      exp?: number;
    };
    if (parsed.role !== 'staff') return false;
    if (!parsed.exp || parsed.exp < Date.now()) return false;
    if (parsed.pv !== pinDigest(staffPin)) return false;
    return true;
  } catch {
    return false;
  }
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

export function isStaffAuthorized(
  req: Request,
  staffPin: string,
  requirePin: boolean
): boolean {
  if (!requirePin) return true;
  const token = parseCookie(req.headers.get('cookie'), STAFF_COOKIE_NAME);
  if (verifyStaffSessionToken(token, staffPin)) return true;
  const headerPin = req.headers.get('x-staff-pin')?.trim();
  if (headerPin && headerPin === staffPin) return true;
  return false;
}
