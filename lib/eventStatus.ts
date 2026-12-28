import { computeTimerView, type TimerState } from './timer';

export type EventPhase = 'upcoming' | 'live' | 'paused' | 'concluded';

export interface DerivedEventStatus {
  phase: EventPhase;
  statusLabel: string;
  badgeStatus: string;
  registrationLabel: string;
  canRegister: boolean;
  formattedStartIst: string;
  countdownSummary: string;
}

export const IST_TIMEZONE = 'Asia/Kolkata';

export function formatIstDateTime(isoOrDate?: Date | string | null): string {
  if (!isoOrDate) return 'Date to be announced';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return 'Date to be announced';
  const datePart = d.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'short',
    day: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart.toUpperCase()} IST`;
}

export function formatIstDateOnly(isoOrDate?: Date | string | null): string {
  if (!isoOrDate) return 'opening ceremony';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return 'opening ceremony';
  return d.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function deriveEventStatus(
  timer: Partial<TimerState> | null | undefined,
  registrationOpen: boolean,
  nowMs: number = Date.now(),
  durationLabel: string = '24 Hours'
): DerivedEventStatus {
  const normalizedTimer: TimerState | null = timer
    ? {
        scheduledStart: timer.scheduledStart ?? null,
        durationMs: timer.durationMs || 86400000,
        status: timer.status || 'not_started',
        startedAt: timer.startedAt ?? null,
        pausedAt: timer.pausedAt ?? null,
        totalPausedMs: timer.totalPausedMs || 0,
      }
    : null;

  const view = computeTimerView(normalizedTimer, nowMs);
  const formattedStartIst = formatIstDateTime(normalizedTimer?.scheduledStart);

  let phase: EventPhase = 'upcoming';
  if (view.status === 'running') {
    phase = 'live';
  } else if (view.status === 'paused') {
    phase = 'paused';
  } else if (view.status === 'ended' || view.isOver) {
    phase = 'concluded';
  } else {
    phase = 'upcoming';
  }

  const canRegister = Boolean(registrationOpen);

  let registrationLabel: string;
  if (phase === 'concluded') {
    registrationLabel = 'Event concluded';
  } else if (phase === 'live') {
    registrationLabel = canRegister ? 'Sprint live, late check-in open' : 'Sprint live';
  } else if (phase === 'paused') {
    registrationLabel = 'Sprint paused';
  } else {
    registrationLabel = canRegister ? 'Registrations open' : 'Registrations closed';
  }

  let badgeStatus: string;
  if (phase === 'concluded') {
    badgeStatus = 'CONCLUDED';
  } else if (phase === 'live') {
    badgeStatus = 'IN PROGRESS';
  } else if (phase === 'paused') {
    badgeStatus = 'PAUSED';
  } else {
    badgeStatus = canRegister ? 'REG OPEN' : 'UPCOMING';
  }

  let countdownSummary: string;
  if (phase === 'live') {
    countdownSummary = `Live now: ${view.days > 0 ? `${view.days}d ` : ''}${view.hours}h ${view.minutes}m left`;
  } else if (phase === 'paused') {
    countdownSummary = 'Timer paused';
  } else if (phase === 'concluded') {
    countdownSummary = 'Hackathon concluded';
  } else if (view.remainingMs > 0) {
    countdownSummary = `Starts in ${view.days}d ${view.hours}h ${view.minutes}m`;
  } else if (normalizedTimer?.scheduledStart) {
    countdownSummary = formattedStartIst;
  } else {
    countdownSummary = `${durationLabel} Campus Sprint`;
  }

  const statusLabel =
    phase === 'live'
      ? 'Live Now'
      : phase === 'paused'
        ? 'Paused'
        : phase === 'concluded'
          ? 'Concluded'
          : 'Upcoming';

  return {
    phase,
    statusLabel,
    badgeStatus,
    registrationLabel,
    canRegister,
    formattedStartIst,
    countdownSummary,
  };
}
