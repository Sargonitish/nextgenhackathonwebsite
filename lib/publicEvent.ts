import type { DistributionCheckpoint, EventSettings, SubmissionConfig } from '@/db/schema';
import { normalizeSubmissionConfig } from './submissions';
import { normalizeDistributionCheckpoints } from './venueOps';

export interface PublicPaymentSettings {
  isPaid: boolean;
  amount: number;
  feeMode: 'per_team' | 'per_member';
  upiId?: string;
  upiQrUrl?: string;
  instructions?: string;
}

export interface PublicEventSettings {
  registrationOpen: boolean;
  registrationDeadline: string | null;
  maxTeams: number | null;
  minTeamSize: number;
  maxTeamSize: number;
  allowRosterEdits: boolean;
  organizerSignupOpen: boolean;
  payment: PublicPaymentSettings;
  submissionConfig: SubmissionConfig;
  distributionCheckpoints: DistributionCheckpoint[];
}

/**
 * Returns only the payment fields participants need on public pages.
 * When paid mode is disabled, UPI details are omitted so stale values are not exposed.
 */
export function pickPublicPaymentSettings(
  payment?: EventSettings['payment'] | null
): PublicPaymentSettings {
  const isPaid = Boolean(payment?.isPaid);
  if (!isPaid) {
    return {
      isPaid: false,
      amount: 0,
      feeMode: 'per_team',
    };
  }

  const out: PublicPaymentSettings = {
    isPaid: true,
    amount: Number(payment?.amount) || 0,
    feeMode: payment?.feeMode === 'per_member' ? 'per_member' : 'per_team',
  };

  const upiId = payment?.upiId?.trim();
  const upiQrUrl = payment?.upiQrUrl?.trim();
  const instructions = payment?.instructions?.trim();

  if (upiId) out.upiId = upiId;
  if (upiQrUrl) out.upiQrUrl = upiQrUrl;
  if (instructions) out.instructions = instructions;

  return out;
}

/**
 * Strict public allowlist for `events.settings`.
 * Explicitly excludes private/admin fields such as `organizerSignupCode`
 * and future integration configs (e.g. Google Form backup URLs / field IDs).
 */
export function pickPublicEventSettings(
  settings?: Partial<EventSettings> | null
): PublicEventSettings {
  const rawMaxTeams = settings?.maxTeams;
  const maxTeams =
    typeof rawMaxTeams === 'number' && Number.isFinite(rawMaxTeams) && rawMaxTeams > 0
      ? rawMaxTeams
      : null;

  const minTeamSize = Math.max(1, Number(settings?.minTeamSize ?? 2) || 2);
  const maxTeamSize = Math.max(minTeamSize, Number(settings?.maxTeamSize ?? 4) || 4);

  return {
    registrationOpen: settings?.registrationOpen ?? true,
    registrationDeadline: settings?.registrationDeadline ?? null,
    maxTeams,
    minTeamSize,
    maxTeamSize,
    allowRosterEdits: settings?.allowRosterEdits !== false,
    organizerSignupOpen: settings?.organizerSignupOpen ?? true,
    payment: pickPublicPaymentSettings(settings?.payment),
    submissionConfig: normalizeSubmissionConfig(settings?.submissionConfig),
    distributionCheckpoints: normalizeDistributionCheckpoints(settings?.distributionCheckpoints),
  };
}
