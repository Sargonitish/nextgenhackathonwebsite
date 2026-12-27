import nodemailer, { Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { and, eq, gte, sql } from 'drizzle-orm';
import { db, emailLogs, emailTemplates, events, mailSenderState } from '@/db';
import { EmailTemplateKey, ensureDefaultTemplates } from './dbHelpers';
import { renderEmailFromTemplate, escapeHtml } from './emailRender';
import { getSiteUrl } from './siteUrl';
import { checkRateLimit } from './rateLimit';
import { scheduleActivityLogBackup } from './googleFormBackup';
import { dispatchOpsWebhookInBackground } from './opsWebhook';
import {
  type ConfiguredMailSender,
  type MailSenderStateRecord,
  type PublicMailSenderStatus,
  executeSendWithFailover,
  parseConfiguredMailSenders,
} from './mailSenders';

declare global {
  // eslint-disable-next-line no-var
  var _smtpTransporters: Map<string, Transporter> | undefined;
  // eslint-disable-next-line no-var
  var _adminDigestQueue:
    | {
        items: {
          name: string;
          email: string;
          phone: string;
          duty: string;
          college: string;
          department: string;
          note: string;
        }[];
      }
    | undefined;
}

export function getConfiguredMailSenders(): ConfiguredMailSender[] {
  return parseConfiguredMailSenders(process.env);
}

export function isMailConfigured(): boolean {
  return getConfiguredMailSenders().length > 0;
}

function getTransporterForSender(sender: ConfiguredMailSender): Transporter {
  if (!global._smtpTransporters) {
    global._smtpTransporters = new Map<string, Transporter>();
  }
  const key = `${sender.host}:${sender.port}:${sender.emailLower}:${sender.pass.slice(0, 4)}`;
  let transporter = global._smtpTransporters.get(key);
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: sender.host,
      port: sender.port,
      secure: sender.port === 465,
      auth: { user: sender.user, pass: sender.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    global._smtpTransporters.set(key, transporter);
  }
  return transporter;
}

/**
 * Counts RECIPIENTS sent over a rolling 24-hour window, per sender email, across ALL events.
 * Legacy email_logs rows without triggered_by->>'senderEmail' are attributed to Slot 1.
 */
export async function getRolling24hRecipientCountsBySender(): Promise<Map<string, number>> {
  const senders = getConfiguredMailSenders();
  const slot1Email = senders[0]?.emailLower || '';
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const rows = await db
    .select({
      senderEmail: sql<string | null>`lower(trim(${emailLogs.triggeredBy}->>'senderEmail'))`,
      recipientCount: sql<number>`coalesce(sum(jsonb_array_length(${emailLogs.to})), 0)::int`,
    })
    .from(emailLogs)
    .where(and(eq(emailLogs.status, 'sent'), gte(emailLogs.createdAt, since)))
    .groupBy(sql`lower(trim(${emailLogs.triggeredBy}->>'senderEmail'))`);

  const counts = new Map<string, number>();
  for (const r of rows) {
    const emailKey = r.senderEmail || slot1Email;
    if (!emailKey) continue;
    counts.set(emailKey, (counts.get(emailKey) || 0) + Number(r.recipientCount || 0));
  }
  return counts;
}

async function getDbSenderState(senderEmailLower: string): Promise<MailSenderStateRecord | null> {
  try {
    const rows = await db
      .select()
      .from(mailSenderState)
      .where(eq(mailSenderState.senderEmail, senderEmailLower))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      senderEmail: row.senderEmail,
      broken: row.broken,
      cooldownUntil: row.cooldownUntil,
      lastError: row.lastError,
      updatedAt: row.updatedAt,
    };
  } catch (err) {
    console.error('Failed to read mail_sender_state:', err);
    return null;
  }
}

async function setDbSenderState(
  senderEmailLower: string,
  patch: { broken: boolean; cooldownUntil: Date | null; lastError: string | null }
): Promise<void> {
  try {
    await db
      .insert(mailSenderState)
      .values({
        senderEmail: senderEmailLower,
        broken: patch.broken,
        cooldownUntil: patch.cooldownUntil,
        lastError: patch.lastError,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: mailSenderState.senderEmail,
        set: {
          broken: patch.broken,
          cooldownUntil: patch.cooldownUntil,
          lastError: patch.lastError,
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    console.error('Failed to persist mail_sender_state:', err);
  }
}

export async function clearMailSenderState(senderEmail: string): Promise<void> {
  const emailLower = senderEmail.trim().toLowerCase();
  if (!emailLower) return;
  await setDbSenderState(emailLower, {
    broken: false,
    cooldownUntil: null,
    lastError: null,
  });
}

export interface SenderStatusSummary {
  slot: number;
  label: string;
  email: string;
  host: string;
  port: number;
  sentLast24h: number;
  dailyLimit: number;
  status: PublicMailSenderStatus;
  broken: boolean;
  cooldownUntil: string | null;
  lastError: string | null;
}

export async function getMailSendersStatus(event?: {
  emailSettings?: {
    dailyLimit?: number;
    activeSenderEmail?: string | null;
    autoFailover?: boolean;
  } | null;
} | null) {
  const senders = getConfiguredMailSenders();
  const dailyLimit = event?.emailSettings?.dailyLimit ?? 450;
  const autoFailover = event?.emailSettings?.autoFailover ?? true;
  const savedActive = event?.emailSettings?.activeSenderEmail?.trim().toLowerCase() || '';
  const effectiveActiveEmail =
    senders.find((s) => s.emailLower === savedActive)?.emailLower ||
    senders[0]?.emailLower ||
    null;

  const [countsMap, stateRows] = await Promise.all([
    getRolling24hRecipientCountsBySender(),
    db.select().from(mailSenderState).catch(() => []),
  ]);

  const stateMap = new Map<string, MailSenderStateRecord>();
  for (const s of stateRows) {
    stateMap.set(s.senderEmail.toLowerCase(), {
      senderEmail: s.senderEmail,
      broken: s.broken,
      cooldownUntil: s.cooldownUntil,
      lastError: s.lastError,
      updatedAt: s.updatedAt,
    });
  }

  const nowMs = Date.now();
  let totalSentLast24h = 0;

  const list: SenderStatusSummary[] = senders.map((sender) => {
    const sentLast24h = countsMap.get(sender.emailLower) || 0;
    totalSentLast24h += sentLast24h;
    const st = stateMap.get(sender.emailLower);
    const inCooldown = Boolean(st?.cooldownUntil && st.cooldownUntil.getTime() > nowMs);

    let status: PublicMailSenderStatus =
      sender.emailLower === effectiveActiveEmail ? 'active' : 'standby';
    if (st?.broken) {
      status = 'broken';
    } else if (inCooldown) {
      status = 'cooldown';
    } else if (sentLast24h >= dailyLimit) {
      status = 'limit_reached';
    }

    return {
      slot: sender.slot,
      label: sender.label,
      email: sender.user,
      host: sender.host,
      port: sender.port,
      sentLast24h,
      dailyLimit,
      status,
      broken: Boolean(st?.broken),
      cooldownUntil: inCooldown && st?.cooldownUntil ? st.cooldownUntil.toISOString() : null,
      lastError: st?.lastError || null,
    };
  });

  return {
    senders: list,
    activeSenderEmail: effectiveActiveEmail,
    autoFailover,
    dailyLimit,
    totalSentLast24h,
    totalCapacity24h: senders.length * dailyLimit,
  };
}

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  attachments?: nodemailer.SendMailOptions['attachments'];
  replyTo?: string | null;
  senderName?: string;
  bypassEnabledCheck?: boolean;
  emailEnabled?: boolean;
  dailyLimit?: number;
  activeSenderEmail?: string | null;
  autoFailover?: boolean;
  forceSenderEmail?: string | null;
  meta: {
    eventId?: string | null;
    teamId?: string | null;
    templateKey: string;
    triggeredBy: {
      type: 'auto' | 'admin' | 'system';
      id: string;
      name: string;
    };
  };
}

export interface SendMailResult {
  ok: boolean;
  messageId?: string;
  senderEmail?: string;
  failoverUsed?: boolean;
  reason?: 'NOT_CONFIGURED' | 'DISABLED' | 'DAILY_LIMIT' | 'SMTP_ERROR' | 'DELIVERY_UNKNOWN';
  error?: string;
}

async function resolveEventMailPrefs(eventId?: string | null): Promise<{
  activeSenderEmail: string | null;
  autoFailover: boolean;
  dailyLimit: number;
}> {
  try {
    const rows = eventId
      ? await db
          .select({ emailSettings: events.emailSettings })
          .from(events)
          .where(eq(events.id, eventId))
          .limit(1)
      : await db
          .select({ emailSettings: events.emailSettings })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const es = rows[0]?.emailSettings;
    return {
      activeSenderEmail: es?.activeSenderEmail ?? null,
      autoFailover: es?.autoFailover ?? true,
      dailyLimit: es?.dailyLimit ?? 450,
    };
  } catch {
    return { activeSenderEmail: null, autoFailover: true, dailyLimit: 450 };
  }
}

export async function sendMail(options: SendMailOptions): Promise<SendMailResult> {
  const recipients = (Array.isArray(options.to) ? options.to : [options.to])
    .map((e) => e.trim())
    .filter(Boolean);

  if (recipients.length === 0) {
    return { ok: false, reason: 'SMTP_ERROR', error: 'No recipients provided' };
  }

  if (!options.bypassEnabledCheck && options.emailEnabled === false) {
    return { ok: false, reason: 'DISABLED', error: 'Email sending is disabled in Event Settings' };
  }

  const senders = getConfiguredMailSenders();
  if (senders.length === 0) {
    const errMsg = 'SMTP is not configured (missing SMTP_HOST, SMTP_USER, or SMTP_PASS)';
    try {
      await db.insert(emailLogs).values({
        eventId: options.meta.eventId || null,
        teamId: options.meta.teamId || null,
        templateKey: options.meta.templateKey,
        to: recipients,
        subject: options.subject,
        status: 'failed',
        error: errMsg,
        messageId: null,
        triggeredBy: options.meta.triggeredBy,
      });
    } catch {}
    return { ok: false, reason: 'NOT_CONFIGURED', error: errMsg };
  }

  let activeSenderEmail = options.activeSenderEmail;
  let autoFailover = options.autoFailover;
  let dailyLimit = options.dailyLimit;

  if (
    activeSenderEmail === undefined ||
    autoFailover === undefined ||
    dailyLimit === undefined
  ) {
    const prefs = await resolveEventMailPrefs(options.meta.eventId);
    if (activeSenderEmail === undefined) activeSenderEmail = prefs.activeSenderEmail;
    if (autoFailover === undefined) autoFailover = prefs.autoFailover;
    if (dailyLimit === undefined) dailyLimit = prefs.dailyLimit;
  }

  const countsMap = await getRolling24hRecipientCountsBySender();
  const senderName = (options.senderName || 'HACKX 2026 Team').replace(/["\r\n]/g, '');

  const result = await executeSendWithFailover({
    senders,
    activeSenderEmail,
    autoFailover,
    forceSenderEmail: options.forceSenderEmail || null,
    dailyLimit: dailyLimit ?? 450,
    recipientCount: recipients.length,
    getSentLast24h: async (emailLower) => countsMap.get(emailLower) || 0,
    getSenderState: getDbSenderState,
    setSenderState: setDbSenderState,
    sendWithSender: async (sender) => {
      const transporter = getTransporterForSender(sender);
      // From address always matches the account actually sending
      const info = await transporter.sendMail({
        from: `"${senderName}" <${sender.user}>`,
        to: recipients.join(', '),
        replyTo: options.replyTo || undefined,
        subject: options.subject,
        html: options.html,
        text: options.text,
        attachments: options.attachments,
      });
      return { messageId: info.messageId };
    },
  });

  try {
    await db.insert(emailLogs).values({
      eventId: options.meta.eventId || null,
      teamId: options.meta.teamId || null,
      templateKey: options.meta.templateKey,
      to: recipients,
      subject: options.subject,
      status: result.ok ? 'sent' : 'failed',
      error: result.ok ? null : result.error || 'Unknown SMTP error',
      messageId: result.ok ? result.messageId || null : null,
      triggeredBy: {
        ...options.meta.triggeredBy,
        ...(result.senderEmail ? { senderEmail: result.senderEmail } : {}),
      },
    });
  } catch {}

  scheduleActivityLogBackup(options.meta.eventId || null, {
    category: 'emails',
    action: options.meta.templateKey,
    actor: result.senderEmail || options.meta.triggeredBy.name,
    target: options.meta.teamId || recipients.join(', '),
    status: result.ok ? 'sent' : 'failed',
    details: result.ok
      ? `Sent "${options.subject}" to ${recipients.length} recipient(s)`
      : `Failed "${options.subject}": ${result.error || 'Unknown SMTP error'}`,
  });

  return result;
}

export async function generateTicketQrBuffer(
  teamId: string,
  checkinToken: string,
  siteUrl: string
): Promise<Buffer> {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const checkinUrl = `${cleanSiteUrl}/checkin?team=${encodeURIComponent(teamId)}&token=${encodeURIComponent(checkinToken)}`;
  return QRCode.toBuffer(checkinUrl, {
    width: 220,
    margin: 2,
    color: {
      dark: '#141923',
      light: '#F5F2E9',
    },
  });
}

export async function sendTeamTemplateEmail(params: {
  event: any;
  team: any;
  templateKey: EmailTemplateKey;
  triggeredBy: { type: 'auto' | 'admin' | 'system'; id: string; name: string };
  bypassEnabledCheck?: boolean;
}): Promise<SendMailResult> {
  const { event, team, templateKey, triggeredBy, bypassEnabledCheck = false } = params;
  const eventId = String(event.id || event._id);
  await ensureDefaultTemplates(eventId);

  const tplRows = await db
    .select()
    .from(emailTemplates)
    .where(and(eq(emailTemplates.eventId, eventId), eq(emailTemplates.key, templateKey)))
    .limit(1);
  const template = tplRows[0];

  if (!template) {
    return { ok: false, reason: 'SMTP_ERROR', error: `Template "${templateKey}" not found.` };
  }

  let siteUrl: string;
  try {
    siteUrl = getSiteUrl();
  } catch (err: any) {
    return { ok: false, reason: 'SMTP_ERROR', error: err?.message || 'Missing NEXT_PUBLIC_SITE_URL' };
  }

  const emailSettings = event.emailSettings || {};
  const recipientsMode = emailSettings.recipients || 'leader';
  const targetMembers =
    recipientsMode === 'all_members'
      ? team.members || []
      : [team.members?.find((m: any) => m.isLeader) || team.members?.[0]].filter(Boolean);

  if (targetMembers.length === 0) {
    return { ok: false, reason: 'SMTP_ERROR', error: 'Team has no valid recipients.' };
  }

  const needsQr = template.key === 'confirmation' || Boolean(template.sections?.qr);
  const qrBuffer = needsQr
    ? await generateTicketQrBuffer(team.teamId, team.checkinToken, siteUrl)
    : null;

  const attachments = qrBuffer
    ? [
        {
          filename: `${team.teamId}-qr.png`,
          content: qrBuffer,
          cid: 'ticket-qr',
        },
      ]
    : undefined;

  let lastResult: SendMailResult = { ok: false, reason: 'SMTP_ERROR', error: 'No emails sent' };

  for (const member of targetMembers) {
    const rendered = renderEmailFromTemplate({
      template,
      event,
      team,
      recipientName: member.name,
      siteUrl,
      qrSrc: 'cid:ticket-qr',
    });

    lastResult = await sendMail({
      to: member.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      attachments,
      replyTo: emailSettings.replyTo || null,
      senderName: emailSettings.senderName || event.name || 'HACKX 2026 Team',
      bypassEnabledCheck,
      emailEnabled: Boolean(emailSettings.enabled),
      dailyLimit: emailSettings.dailyLimit ?? 450,
      activeSenderEmail: emailSettings.activeSenderEmail ?? null,
      autoFailover: emailSettings.autoFailover ?? true,
      meta: {
        eventId,
        teamId: team.teamId,
        templateKey,
        triggeredBy,
      },
    });

    if (!lastResult.ok && lastResult.reason === 'DAILY_LIMIT') {
      dispatchOpsWebhookInBackground(event.settings?.opsWebhook, 'lowSmtpQuota', {
        eventName: event.name || 'HackX',
        title: 'SMTP Daily Sending Limit Reached',
        summary: `All configured SMTP senders have reached their rolling 24h limit while emailing team ${team.teamId}.`,
        severity: 'warning',
        fields: [
          { name: 'Template', value: templateKey },
          { name: 'Team ID', value: team.teamId },
          { name: 'Action', value: 'Add another SMTP sender or wait for 24h window reset' },
        ],
      });
      return lastResult;
    }
  }

  return lastResult;
}

export interface OrganizerSignupAlertData {
  name: string;
  email: string;
  phone: string;
  duty: string;
  college: string;
  department: string;
  note: string;
}

/**
 * Throttled admin alert: sends at most 1 email per 5 minutes,
 * batching any additional organizer signups into a single digest email.
 */
export async function sendOrganizerSignupAlert(
  signup: OrganizerSignupAlertData,
  eventId?: string | null
): Promise<void> {
  const adminEmail = process.env.ADMIN_NOTIFY_EMAIL?.trim();
  if (!adminEmail || !isMailConfigured()) return;

  let siteUrl = '';
  try {
    siteUrl = getSiteUrl();
  } catch {
    return;
  }

  try {
    const windowMs = 5 * 60 * 1000;
    const throttleKey = 'admin-alert:organizer-signup:5m';

    if (!global._adminDigestQueue) {
      global._adminDigestQueue = { items: [] };
    }
    global._adminDigestQueue.items.push(signup);

    const rl = await checkRateLimit(throttleKey, 1, windowMs);
    if (!rl.allowed) {
      return;
    }

    const batch = global._adminDigestQueue.items.splice(0);
    const itemsToRender = batch.length > 0 ? batch : [signup];
    const isDigest = itemsToRender.length > 1;
    const reviewUrl = `${siteUrl}/admin/organizers`;

    const subject = isDigest
      ? `[HackX Alert] ${itemsToRender.length} New Organizer Requests`
      : `[HackX Alert] New Organizer Request: ${itemsToRender[0].name}`;

    const rowsHtml = itemsToRender
      .map(
        (item) => `
        <div style="margin-bottom:14px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;">
          <p style="margin:0 0 4px;"><strong>Name:</strong> ${escapeHtml(item.name)}</p>
          <p style="margin:0 0 4px;"><strong>Email:</strong> ${escapeHtml(item.email)}</p>
          <p style="margin:0 0 4px;"><strong>Phone:</strong> ${escapeHtml(item.phone)}</p>
          <p style="margin:0 0 4px;"><strong>Duty:</strong> ${escapeHtml(item.duty)}</p>
          <p style="margin:0 0 4px;"><strong>College/Dept:</strong> ${escapeHtml(item.college)} - ${escapeHtml(item.department)}</p>
          <p style="margin:0;"><strong>Note:</strong> ${escapeHtml(item.note || 'None')}</p>
        </div>`
      )
      .join('');

    const html = `
      <div style="font-family:sans-serif;max-width:600px;color:#0f172a;">
        <h3 style="margin:0 0 12px;">${isDigest ? `${itemsToRender.length} New Organizer Access Requests` : 'New Organizer Access Request'}</h3>
        ${rowsHtml}
        <p><a href="${escapeHtml(reviewUrl)}">Review in Admin Panel</a></p>
      </div>`;

    const text = itemsToRender
      .map(
        (item) =>
          `Name: ${item.name}\nEmail: ${item.email}\nPhone: ${item.phone}\nDuty: ${item.duty}\nCollege/Dept: ${item.college} - ${item.department}\nNote: ${item.note || 'None'}`
      )
      .join('\n---\n')
      .concat(`\n\nReview in Admin Panel: ${reviewUrl}`);

    await sendMail({
      to: adminEmail,
      subject,
      html,
      text,
      bypassEnabledCheck: true,
      senderName: 'HackX System',
      meta: {
        eventId: eventId || null,
        teamId: null,
        templateKey: 'admin_alert',
        triggeredBy: { type: 'system', id: 'system', name: 'Organizer Signup Alert' },
      },
    });
  } catch (err) {
    console.error('Admin notification error:', err);
  }
}
