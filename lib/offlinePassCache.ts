export interface OfflinePassMember {
  name: string;
  isLeader: boolean;
}

export interface OfflinePassData {
  eventName: string;
  teamId: string;
  teamName: string;
  track: string;
  tableNumber: string | null;
  qrDataUrl: string;
  members: OfflinePassMember[];
  savedAt: string;
}

export type SaveOfflinePassInput = Omit<OfflinePassData, 'savedAt'> & {
  savedAt?: string;
};

const OFFLINE_PASS_STORAGE_KEY = 'hackx_offline_pass_v1';

function isValidQrDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/') && value.length > 32;
}

function normalizeMembers(raw: unknown): OfflinePassMember[] {
  if (!Array.isArray(raw)) return [];
  const result: OfflinePassMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { name?: unknown; isLeader?: unknown };
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!name) continue;
    result.push({
      name,
      isLeader: Boolean(candidate.isLeader),
    });
  }
  return result;
}

function normalizePass(raw: unknown): OfflinePassData | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const teamId = typeof record.teamId === 'string' ? record.teamId.trim() : '';
  const teamName = typeof record.teamName === 'string' ? record.teamName.trim() : '';
  const track = typeof record.track === 'string' ? record.track.trim() : '';
  const eventName =
    typeof record.eventName === 'string' && record.eventName.trim()
      ? record.eventName.trim()
      : 'HACKX 2026';
  const tableNumber =
    typeof record.tableNumber === 'string' && record.tableNumber.trim()
      ? record.tableNumber.trim()
      : null;
  const savedAt =
    typeof record.savedAt === 'string' && record.savedAt.trim()
      ? record.savedAt.trim()
      : new Date().toISOString();

  if (!teamId || !isValidQrDataUrl(record.qrDataUrl)) {
    return null;
  }

  return {
    eventName,
    teamId,
    teamName,
    track,
    tableNumber,
    qrDataUrl: record.qrDataUrl,
    members: normalizeMembers(record.members),
    savedAt,
  };
}

/**
 * Saves non-sensitive QR pass display data into localStorage for offline viewing.
 * Returns the normalized pass object on success, or null if unavailable/quota-exceeded.
 */
export function saveOfflinePass(input: SaveOfflinePassInput): OfflinePassData | null {
  if (typeof window === 'undefined') return null;

  const normalized = normalizePass({
    ...input,
    savedAt: input.savedAt || new Date().toISOString(),
  });
  if (!normalized) return null;

  try {
    window.localStorage.setItem(OFFLINE_PASS_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    // Ignore storage quota or private-mode security errors cleanly.
    return null;
  }
}

/**
 * Loads the cached offline QR pass from localStorage, or returns null when absent/invalid.
 */
export function loadOfflinePass(): OfflinePassData | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(OFFLINE_PASS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return normalizePass(parsed);
  } catch {
    return null;
  }
}

/**
 * Removes any cached offline QR pass from localStorage.
 */
export function clearOfflinePass(): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(OFFLINE_PASS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly.
  }
}
