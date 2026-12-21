const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns `YYYY-MM-DD` in IST (`Asia/Kolkata`) for the supplied Date.
 */
export function getShopDateString(date: Date = new Date()): string {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(safeDate);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Returns `YYYYMMDD` in IST (`Asia/Kolkata`) for order IDs and daily token counters.
 */
export function getShopDayKey(date: Date = new Date()): string {
  return getShopDateString(date).replace(/-/g, '');
}

/**
 * Validates `YYYY-MM-DD` and returns `{ createdAt, dayKey }` preserving the IST clock time
 * of `referenceIso` (or now) on the selected shop calendar date.
 */
export function resolveOrderTimestampForBillDate(
  billDate?: string,
  referenceIso?: string
): { createdAt: string; dayKey: string } | null {
  if (!billDate) return null;
  const trimmed = billDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  const refDate = referenceIso ? new Date(referenceIso) : new Date();
  const safeRef = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(safeRef);
  const hh = timeParts.find((p) => p.type === 'hour')?.value ?? '12';
  const mm = timeParts.find((p) => p.type === 'minute')?.value ?? '00';
  const ss = timeParts.find((p) => p.type === 'second')?.value ?? '00';

  const parsed = new Date(`${trimmed}T${hh}:${mm}:${ss}+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;

  return {
    createdAt: parsed.toISOString(),
    dayKey: `${match[1]}${match[2]}${match[3]}`,
  };
}
