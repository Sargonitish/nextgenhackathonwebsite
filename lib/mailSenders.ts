export interface ConfiguredMailSender {
  slot: number;
  label: string;
  user: string;
  emailLower: string;
  pass: string;
  host: string;
  port: number;
}

export type PublicMailSenderStatus =
  | 'active'
  | 'standby'
  | 'limit_reached'
  | 'cooldown'
  | 'broken';

export interface MailSenderStateRecord {
  senderEmail: string;
  broken: boolean;
  cooldownUntil: Date | null;
  lastError: string | null;
  updatedAt?: Date;
}

export type SmtpErrorCategory =
  | 'auth_failed'
  | 'daily_limit'
  | 'temp_error'
  | 'invalid_recipient'
  | 'delivery_unknown';

export interface SmtpErrorClassification {
  category: SmtpErrorCategory;
  retryNextSender: boolean;
  markBroken: boolean;
  cooldownMs: number;
  summary: string;
}

export const LONG_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours for 550 5.4.5 daily limit
export const SHORT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes for temporary server/connect failures

/**
 * Reads configured SMTP senders from environment variables:
 * Slot 1: SMTP_USER, SMTP_PASS (SMTP_HOST, SMTP_PORT, SMTP_LABEL)
 * Slots 2..10: SMTP_USER_N, SMTP_PASS_N (optional SMTP_HOST_N, SMTP_PORT_N, SMTP_LABEL_N)
 */
export function parseConfiguredMailSenders(
  env: Record<string, string | undefined> = process.env
): ConfiguredMailSender[] {
  const defaultHost = env.SMTP_HOST?.trim() || '';
  const defaultPort = Number(env.SMTP_PORT) || 465;

  const senders: ConfiguredMailSender[] = [];
  const seenEmails = new Set<string>();

  for (let slot = 1; slot <= 10; slot++) {
    const suffix = slot === 1 ? '' : `_${slot}`;
    const user = env[`SMTP_USER${suffix}`]?.trim() || '';
    const pass = env[`SMTP_PASS${suffix}`]?.trim() || '';
    const host = env[`SMTP_HOST${suffix}`]?.trim() || defaultHost;
    const rawPort = env[`SMTP_PORT${suffix}`]?.trim();
    const port = rawPort ? Number(rawPort) || defaultPort : defaultPort;
    const label =
      env[`SMTP_LABEL${suffix}`]?.trim() || (slot === 1 ? 'Primary' : `Sender #${slot}`);

    if (!user || !pass || !host) continue;
    const emailLower = user.toLowerCase();
    if (seenEmails.has(emailLower)) continue;
    seenEmails.add(emailLower);

    senders.push({
      slot,
      label,
      user,
      emailLower,
      pass,
      host,
      port,
    });
  }

  return senders;
}

/**
 * Selects ordered candidate senders by email address (never by slot index).
 * If the saved activeSenderEmail is missing or no longer configured, falls back to slot 1.
 */
export function selectCandidateSenders(params: {
  senders: ConfiguredMailSender[];
  activeSenderEmail?: string | null;
  autoFailover?: boolean;
  forceSenderEmail?: string | null;
}): ConfiguredMailSender[] {
  const { senders, activeSenderEmail, autoFailover = true, forceSenderEmail } = params;
  if (senders.length === 0) return [];

  if (forceSenderEmail) {
    const target = forceSenderEmail.trim().toLowerCase();
    const forced = senders.find((s) => s.emailLower === target);
    return forced ? [forced] : [];
  }

  const normalizedActive = activeSenderEmail?.trim().toLowerCase() || '';
  const primaryIdx = normalizedActive
    ? senders.findIndex((s) => s.emailLower === normalizedActive)
    : -1;
  const startIdx = primaryIdx >= 0 ? primaryIdx : 0;

  if (!autoFailover) {
    return [senders[startIdx]];
  }

  return [...senders.slice(startIdx), ...senders.slice(0, startIdx)];
}

/**
 * Classifies Nodemailer / SMTP errors strictly using SMTP response codes,
 * enhanced status codes (RFC 3463), and Nodemailer error codes/commands.
 * Never matches on loose words such as "450", "quota", or "too many" alone.
 */
export function classifySmtpError(error: any): SmtpErrorClassification {
  const code = String(error?.code || '').toUpperCase();
  const responseCode =
    typeof error?.responseCode === 'number'
      ? error.responseCode
      : Number(error?.responseCode) || 0;
  const command = String(error?.command || '').toUpperCase();
  const response = String(error?.response || error?.message || '');
  const rawMessage = String(error?.message || 'Unknown SMTP error');

  // Extract RFC 3463 enhanced status code if present (e.g. "5.4.5", "5.1.1", "5.7.8")
  const enhancedMatch = response.match(/\b([245]\.\d{1,3}\.\d{1,3})\b/);
  const enhanced = enhancedMatch ? enhancedMatch[1] : '';

  // 1. Authentication failure
  if (
    code === 'EAUTH' ||
    responseCode === 535 ||
    responseCode === 534 ||
    enhanced === '5.7.8' ||
    enhanced === '5.7.9'
  ) {
    return {
      category: 'auth_failed',
      retryNextSender: true,
      markBroken: true,
      cooldownMs: 0,
      summary: `Authentication failed (${responseCode || code || enhanced}): ${rawMessage}`,
    };
  }

  // 2. Gmail / SMTP 550 5.4.5 daily user sending limit
  if (responseCode === 550 && enhanced === '5.4.5') {
    return {
      category: 'daily_limit',
      retryNextSender: true,
      markBroken: false,
      cooldownMs: LONG_COOLDOWN_MS,
      summary: `Daily sending limit reached (550 5.4.5): ${rawMessage}`,
    };
  }

  // 3. Invalid recipient (permanent 5xx recipient/envelope rejection)
  const recipientEnhancedCodes = new Set([
    '5.1.0',
    '5.1.1',
    '5.1.2',
    '5.1.3',
    '5.1.6',
    '5.1.10',
    '5.2.1',
    '5.2.2',
  ]);
  if (
    code === 'EENVELOPE' ||
    recipientEnhancedCodes.has(enhanced) ||
    (responseCode >= 550 && responseCode <= 554 && enhanced !== '5.4.5')
  ) {
    return {
      category: 'invalid_recipient',
      retryNextSender: false,
      markBroken: false,
      cooldownMs: 0,
      summary: `Invalid recipient or permanent rejection (${responseCode || code}): ${rawMessage}`,
    };
  }

  // 4. Timeout or dropped connection AFTER DATA may have been transmitted -> delivery unknown, DO NOT retry
  const isPostDataCommand = command === 'DATA' || command === 'BODY' || command === 'BDAT';
  const isTimeoutOrDrop =
    code === 'ETIMEDOUT' ||
    code === 'ESOCKET' ||
    code === 'ECONNRESET' ||
    code === 'EPIPE';
  if (isTimeoutOrDrop && isPostDataCommand) {
    return {
      category: 'delivery_unknown',
      retryNextSender: false,
      markBroken: false,
      cooldownMs: 0,
      summary: `Delivery unknown (connection timed out or dropped during ${command || 'transmission'}): ${rawMessage}`,
    };
  }

  // 5. Temporary 4xx SMTP rejection or pre-send connection failure -> short cooldown, try next
  const isTemp4xx = responseCode >= 400 && responseCode < 500;
  const isPreSendConnectErr =
    !isPostDataCommand &&
    (code === 'ECONNECTION' ||
      code === 'ECONNREFUSED' ||
      code === 'ENOTFOUND' ||
      code === 'EDNS' ||
      code === 'ETLS' ||
      code === 'ETIMEDOUT' ||
      code === 'ESOCKET' ||
      code === 'ECONNRESET' ||
      code === 'EPIPE');

  if (isTemp4xx || isPreSendConnectErr) {
    return {
      category: 'temp_error',
      retryNextSender: true,
      markBroken: false,
      cooldownMs: SHORT_COOLDOWN_MS,
      summary: `Temporary SMTP failure (${responseCode || code}): ${rawMessage}`,
    };
  }

  // Conservative fallback: do not blindly retry unknown post-send errors
  return {
    category: 'delivery_unknown',
    retryNextSender: false,
    markBroken: false,
    cooldownMs: 0,
    summary: `Delivery unknown: ${rawMessage}`,
  };
}

export interface FailoverAttemptResult {
  ok: boolean;
  messageId?: string;
  senderEmail?: string;
  failoverUsed?: boolean;
  reason?: 'NOT_CONFIGURED' | 'DAILY_LIMIT' | 'SMTP_ERROR' | 'DELIVERY_UNKNOWN';
  error?: string;
  category?: SmtpErrorCategory;
}

export interface FailoverDeps {
  senders: ConfiguredMailSender[];
  activeSenderEmail?: string | null;
  autoFailover?: boolean;
  forceSenderEmail?: string | null;
  dailyLimit: number;
  recipientCount: number;
  nowMs?: number;
  getSentLast24h: (senderEmail: string) => Promise<number>;
  getSenderState: (senderEmail: string) => Promise<MailSenderStateRecord | null>;
  setSenderState: (
    senderEmail: string,
    patch: { broken: boolean; cooldownUntil: Date | null; lastError: string | null }
  ) => Promise<void>;
  sendWithSender: (sender: ConfiguredMailSender) => Promise<{ messageId?: string }>;
}

/**
 * Core multi-sender failover loop (pure orchestration with injectable deps so
 * mocked transports can test every error classification row deterministically).
 */
export async function executeSendWithFailover(
  deps: FailoverDeps
): Promise<FailoverAttemptResult> {
  const nowMs = deps.nowMs ?? Date.now();
  const candidates = selectCandidateSenders({
    senders: deps.senders,
    activeSenderEmail: deps.activeSenderEmail,
    autoFailover: deps.autoFailover,
    forceSenderEmail: deps.forceSenderEmail,
  });

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'NOT_CONFIGURED',
      error: deps.forceSenderEmail
        ? `Sender "${deps.forceSenderEmail}" is not configured in environment variables.`
        : 'SMTP is not configured (missing SMTP_HOST, SMTP_USER, or SMTP_PASS).',
    };
  }

  const isForcedSingle = Boolean(deps.forceSenderEmail);
  let exhaustedCount = 0;
  let tempErrorCount = 0;
  let brokenCount = 0;
  let lastError = 'All configured mail senders failed.';
  let lastSenderEmail: string | undefined;

  for (let i = 0; i < candidates.length; i++) {
    const sender = candidates[i];
    const state = await deps.getSenderState(sender.emailLower);

    if (!isForcedSingle) {
      if (state?.broken) {
        brokenCount++;
        continue;
      }
      if (state?.cooldownUntil && state.cooldownUntil.getTime() > nowMs) {
        exhaustedCount++;
        continue;
      }
      const sent24h = await deps.getSentLast24h(sender.emailLower);
      if (sent24h + deps.recipientCount > deps.dailyLimit) {
        exhaustedCount++;
        continue;
      }
    }

    lastSenderEmail = sender.user;
    try {
      const info = await deps.sendWithSender(sender);
      // Clear previous broken/cooldown state on successful send
      if (state?.broken || state?.cooldownUntil || state?.lastError) {
        await deps.setSenderState(sender.emailLower, {
          broken: false,
          cooldownUntil: null,
          lastError: null,
        });
      }
      return {
        ok: true,
        messageId: info.messageId,
        senderEmail: sender.user,
        failoverUsed: i > 0,
      };
    } catch (err) {
      const classified = classifySmtpError(err);
      lastError = classified.summary;

      if (classified.category === 'auth_failed') {
        brokenCount++;
        await deps.setSenderState(sender.emailLower, {
          broken: true,
          cooldownUntil: null,
          lastError: classified.summary,
        });
        if (!classified.retryNextSender || isForcedSingle) {
          return {
            ok: false,
            reason: 'SMTP_ERROR',
            category: 'auth_failed',
            senderEmail: sender.user,
            error: classified.summary,
          };
        }
        continue;
      }

      if (classified.category === 'daily_limit') {
        exhaustedCount++;
        await deps.setSenderState(sender.emailLower, {
          broken: false,
          cooldownUntil: new Date(nowMs + classified.cooldownMs),
          lastError: classified.summary,
        });
        if (!classified.retryNextSender || isForcedSingle) {
          return {
            ok: false,
            reason: 'DAILY_LIMIT',
            category: 'daily_limit',
            senderEmail: sender.user,
            error: classified.summary,
          };
        }
        continue;
      }

      if (classified.category === 'temp_error') {
        tempErrorCount++;
        await deps.setSenderState(sender.emailLower, {
          broken: false,
          cooldownUntil: new Date(nowMs + classified.cooldownMs),
          lastError: classified.summary,
        });
        if (!classified.retryNextSender || isForcedSingle) {
          return {
            ok: false,
            reason: 'SMTP_ERROR',
            category: 'temp_error',
            senderEmail: sender.user,
            error: classified.summary,
          };
        }
        continue;
      }

      if (classified.category === 'invalid_recipient') {
        // No cooldown, no retry
        return {
          ok: false,
          reason: 'SMTP_ERROR',
          category: 'invalid_recipient',
          senderEmail: sender.user,
          error: classified.summary,
        };
      }

      // delivery_unknown: do NOT retry, do NOT mark broken
      return {
        ok: false,
        reason: 'DELIVERY_UNKNOWN',
        category: 'delivery_unknown',
        senderEmail: sender.user,
        error: classified.summary,
      };
    }
  }

  // Every candidate was skipped or failed with failover.
  // Only report DAILY_LIMIT when at least one sender hit a daily quota/limit, not purely temp errors.
  if (exhaustedCount > 0 && exhaustedCount + brokenCount + tempErrorCount >= candidates.length) {
    return {
      ok: false,
      reason: 'DAILY_LIMIT',
      senderEmail: lastSenderEmail,
      error: `All usable mail senders have reached their rolling 24-hour quota or are in cooldown (${candidates.length} configured).`,
    };
  }

  return {
    ok: false,
    reason: 'SMTP_ERROR',
    ...(tempErrorCount > 0 ? { category: 'temp_error' as const } : {}),
    senderEmail: lastSenderEmail,
    error: lastError,
  };
}
