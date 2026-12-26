import { eq } from 'drizzle-orm';
import { db, events, googleFormSync, type GoogleFormBackupConfig } from '@/db';
import { getActiveEvent } from './activeEvent';
import { runInBackground } from './background';
import {
  type BackupLogCategory,
  DEFAULT_GOOGLE_FORM_BACKUP,
  googleFormBackupSchema,
  normalizeGoogleFormActionUrl,
  parsePrefilledGoogleFormUrl,
  type ParsedPrefilledForm,
  type UrlValidationResult,
} from './googleFormShared';

export {
  type BackupLogCategory,
  DEFAULT_GOOGLE_FORM_BACKUP,
  googleFormBackupSchema,
  normalizeGoogleFormActionUrl,
  parsePrefilledGoogleFormUrl,
  type ParsedPrefilledForm,
  type UrlValidationResult,
};

export interface GoogleFormPostResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/**
 * Posts URL-encoded entry.<id> fields to a Google Form with a 5-second timeout
 * and redirect: 'manual'. Anything other than HTTP 200 is treated as failed.
 * Never throws into the caller.
 */
export async function postToGoogleForm(
  formUrl: string,
  fields: Record<string, string>,
  fetchImpl: typeof fetch = fetch
): Promise<GoogleFormPostResult> {
  try {
    const validated = normalizeGoogleFormActionUrl(formUrl);
    if (!validated.ok || !validated.formResponseUrl) {
      return { ok: false, error: validated.error || 'Invalid Google Form URL' };
    }

    const body = new URLSearchParams();
    let count = 0;
    for (const [key, val] of Object.entries(fields)) {
      if (/^entry\.\d+$/.test(key)) {
        body.append(key, val);
        count++;
      }
    }

    if (count === 0) {
      return { ok: false, error: 'No valid entry.<id> fields mapped for this Google Form.' };
    }

    const res = await fetchImpl(validated.formResponseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(5_000),
    });

    if (res.status !== 200) {
      return {
        ok: false,
        status: res.status,
        error: `Google Form rejected submission with HTTP ${res.status} (verify the form does not require sign-in and has no required unmapped fields).`,
      };
    }

    return { ok: true, status: 200 };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}

function formatIstNow(date: Date = new Date()): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: true,
  });
}

export interface TeamBackupPayload {
  teamId: string;
  teamName: string;
  track: string;
  leaderEmail: string;
  paymentStatus?: string;
  paymentAmount?: number;
  paymentRef?: string | null;
  createdAt?: Date | string;
  members?: Array<{
    name: string;
    email: string;
    phone: string;
    college: string;
    department?: string;
    year?: string | number;
    registerNumber?: string;
    isLeader?: boolean;
  }>;
}

export function buildRegistrationFormFields(
  fieldMap: GoogleFormBackupConfig['registrationForm']['fields'],
  team: TeamBackupPayload
): Record<string, string> {
  const members = team.members || [];
  const leader = members.find((m) => m.isLeader) || members[0];
  const membersSummary = members
    .map(
      (m, idx) =>
        `${idx + 1}. ${m.name} (${m.email}, ${m.phone}, ${m.college}${m.department ? ` - ${m.department}` : ''}${m.year ? ` Yr ${m.year}` : ''}${m.registerNumber ? ` [${m.registerNumber}]` : ''})`
    )
    .join('\n');

  const registeredAt = team.createdAt
    ? formatIstNow(new Date(team.createdAt))
    : formatIstNow();

  const values: Record<keyof typeof fieldMap, string> = {
    teamId: team.teamId || '',
    teamName: team.teamName || '',
    track: team.track || '',
    leaderName: leader?.name || '',
    leaderEmail: team.leaderEmail || leader?.email || '',
    leaderPhone: leader?.phone || '',
    college: leader?.college || '',
    memberCount: String(members.length || 1),
    membersSummary,
    paymentStatus: team.paymentStatus || 'free',
    paymentAmount: String(team.paymentAmount ?? 0),
    paymentRef: team.paymentRef || '',
    registeredAt,
    rawJson: JSON.stringify({
      teamId: team.teamId,
      teamName: team.teamName,
      track: team.track,
      paymentStatus: team.paymentStatus || 'free',
      paymentAmount: team.paymentAmount ?? 0,
      paymentRef: team.paymentRef || null,
      registeredAt,
      members: members.map((m) => ({
        name: m.name,
        email: m.email,
        phone: m.phone,
        college: m.college,
        department: m.department || '',
        year: m.year ?? '',
        registerNumber: m.registerNumber || '',
        isLeader: Boolean(m.isLeader),
      })),
    }),
  };

  const mapped: Record<string, string> = {};
  for (const [logicalKey, entryId] of Object.entries(fieldMap)) {
    if (entryId && /^entry\.\d+$/.test(entryId)) {
      mapped[entryId] = values[logicalKey as keyof typeof fieldMap] ?? '';
    }
  }
  return mapped;
}

export interface ActivityLogBackupEntry {
  category: BackupLogCategory;
  action: string;
  actor: string;
  target: string;
  status: string;
  details: string;
}

export function buildActivityLogFormFields(
  fieldMap: GoogleFormBackupConfig['logsForm']['fields'],
  eventName: string,
  entry: ActivityLogBackupEntry
): Record<string, string> {
  const values: Record<keyof typeof fieldMap, string> = {
    timestamp: formatIstNow(),
    eventName,
    category: entry.category,
    action: entry.action,
    actor: entry.actor,
    target: entry.target,
    status: entry.status,
    details: entry.details.slice(0, 2000),
  };

  const mapped: Record<string, string> = {};
  for (const [logicalKey, entryId] of Object.entries(fieldMap)) {
    if (entryId && /^entry\.\d+$/.test(entryId)) {
      mapped[entryId] = values[logicalKey as keyof typeof fieldMap] ?? '';
    }
  }
  return mapped;
}

/**
 * Synchronously posts a single team to the Registration Google Form and marks it synced
 * in google_form_sync on HTTP 200. Used by backfill and background registration sync.
 */
export async function syncSingleTeamToGoogleForm(
  eventId: string,
  backup: GoogleFormBackupConfig,
  team: TeamBackupPayload
): Promise<GoogleFormPostResult> {
  if (!backup.enabled || !backup.registrationForm?.enabled || !backup.registrationForm.formUrl) {
    return { ok: false, error: 'Registration Google Form backup is disabled.' };
  }

  const mapped = buildRegistrationFormFields(backup.registrationForm.fields || {}, team);
  const res = await postToGoogleForm(backup.registrationForm.formUrl, mapped);
  if (res.ok) {
    try {
      await db
        .insert(googleFormSync)
        .values({ eventId, teamId: team.teamId, syncedAt: new Date() })
        .onConflictDoNothing();
    } catch (err) {
      console.error('[googleFormBackup] Failed to record google_form_sync row:', err);
    }
  }
  return res;
}

/**
 * Schedules a non-blocking Google Form backup for a new team registration using waitUntil.
 */
export function scheduleRegistrationBackup(
  event: {
    id: string;
    name?: string;
    settings?: { googleFormBackup?: GoogleFormBackupConfig } | null;
  },
  team: TeamBackupPayload
): void {
  const backup = event.settings?.googleFormBackup;
  if (!backup?.enabled) return;

  runInBackground(`gform-register:${team.teamId}`, async () => {
    if (backup.registrationForm?.enabled && backup.registrationForm.formUrl) {
      const regRes = await syncSingleTeamToGoogleForm(event.id, backup, team);
      if (!regRes.ok) {
        console.error(`[googleFormBackup] Registration sync failed for ${team.teamId}: ${regRes.error}`);
      }
    }

    if (
      backup.logsForm?.enabled &&
      backup.logsForm.formUrl &&
      backup.logsForm.categories?.registrations
    ) {
      const logFields = buildActivityLogFormFields(
        backup.logsForm.fields || {},
        event.name || 'HackX',
        {
          category: 'registrations',
          action: 'team_registered',
          actor: team.leaderEmail,
          target: team.teamId,
          status: team.paymentStatus || 'free',
          details: `Team "${team.teamName}" (${team.track}), ${team.members?.length ?? 1} members`,
        }
      );
      const logRes = await postToGoogleForm(backup.logsForm.formUrl, logFields);
      if (!logRes.ok) {
        console.error(`[googleFormBackup] Registration log sync failed: ${logRes.error}`);
      }
    }
  });
}

/**
 * Schedules a non-blocking Google Form activity log backup using waitUntil.
 * Accepts either a loaded event object or an optional eventId (falling back to active event).
 */
export function scheduleActivityLogBackup(
  eventOrId:
    | {
        id: string;
        name?: string;
        settings?: { googleFormBackup?: GoogleFormBackupConfig } | null;
      }
    | string
    | null
    | undefined,
  entry: ActivityLogBackupEntry
): void {
  runInBackground(`gform-log:${entry.category}:${entry.action}`, async () => {
    let targetEvent: {
      id: string;
      name?: string;
      settings?: { googleFormBackup?: GoogleFormBackupConfig } | null;
    } | null = null;

    if (eventOrId && typeof eventOrId === 'object') {
      targetEvent = eventOrId;
    } else if (typeof eventOrId === 'string' && eventOrId.trim()) {
      const rows = await db
        .select({ id: events.id, name: events.name, settings: events.settings })
        .from(events)
        .where(eq(events.id, eventOrId))
        .limit(1);
      targetEvent = rows[0] || null;
    } else {
      targetEvent = await getActiveEvent({ bypassCache: false });
    }

    const backup = targetEvent?.settings?.googleFormBackup;
    if (
      !backup?.enabled ||
      !backup.logsForm?.enabled ||
      !backup.logsForm.formUrl ||
      !backup.logsForm.categories?.[entry.category]
    ) {
      return;
    }

    const fields = buildActivityLogFormFields(
      backup.logsForm.fields || {},
      targetEvent?.name || 'HackX',
      entry
    );
    const res = await postToGoogleForm(backup.logsForm.formUrl, fields);
    if (!res.ok) {
      console.error(`[googleFormBackup] Log sync (${entry.category}/${entry.action}) failed: ${res.error}`);
    }
  });
}
