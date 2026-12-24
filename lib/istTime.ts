const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

/**
 * Formats a Date or ISO timestamp as YYYY-MM-DDTHH:mm in fixed Asia/Kolkata (UTC+05:30)
 * for HTML <input type="datetime-local"> controls.
 */
export function toIstDatetimeLocalValue(
  isoOrDate: string | Date | null | undefined
): string {
  if (!isoOrDate) return '';
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '';

  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = pad4(ist.getUTCFullYear());
  const month = pad2(ist.getUTCMonth() + 1);
  const day = pad2(ist.getUTCDate());
  const hours = pad2(ist.getUTCHours());
  const minutes = pad2(ist.getUTCMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Parses a YYYY-MM-DDTHH:mm (or YYYY-MM-DDTHH:mm:ss) datetime-local value as Asia/Kolkata
 * (UTC+05:30) and returns a canonical UTC ISO timestamp string, or null if invalid.
 */
export function parseIstDatetimeLocal(value: string): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const utcMs = check.getTime() - IST_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

/**
 * Returns the YYYY-MM-DD calendar date key in Asia/Kolkata (UTC+05:30).
 */
export function getIstDateKey(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return '';
  }
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return `${pad4(ist.getUTCFullYear())}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
}

/**
 * Computes exact UTC Date bounds for the current (or given) Asia/Kolkata calendar day:
 * 00:00:00.000+05:30 to 23:59:59.999+05:30.
 */
export function getIstDayBounds(now: Date = new Date()): {
  startUtc: Date;
  endUtc: Date;
  dateKey: string;
} {
  const validNow =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const ist = new Date(validNow.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();

  const startUtc = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endUtc = new Date(startUtc.getTime() + DAY_MS - 1);
  const dateKey = `${pad4(year)}-${pad2(month + 1)}-${pad2(day)}`;

  return { startUtc, endUtc, dateKey };
}
