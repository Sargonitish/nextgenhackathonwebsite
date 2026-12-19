import nodemailer, { Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { and, eq } from 'drizzle-orm';
import { db, emailLogs, emailTemplates } from '@/db';
import { EmailTemplateKey, ensureDefaultTemplates, getTodaySentCount } from './dbHelpers';
import { renderEmailFromTemplate, escapeHtml } from './emailRender';
import { getSiteUrl } from './siteUrl';
import { checkRateLimit } from './rateLimit';

declare global {
  // eslint-disable-next-line no-var
  var _smtpTransporter: Transporter | undefined;
  // eslint-disable-next-line no-var
  var _smtpConfigKey: string | undefined;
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

export function isMailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

function getTransporter(): Transporter | null {
  if (!isMailConfigured()) return null;

  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const configKey = `${host}:${port}:${user}:${pass.slice(0, 4)}`;

  if (!global._smtpTransporter || global._smtpConfigKey !== configKey) {
    global._smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    global._smtpConfigKey = configKey;
  }

  return global._smtpTransporter;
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
  reason?: 'NOT_CONFIGURED' | 'DISABLED' | 'DAILY_LIMIT' | 'SMTP_ERROR';
  error?: string;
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

  const transporter = getTransporter();
  if (!transporter) {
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

  try {
    const limit = options.dailyLimit ?? 450;
    const sentToday = await getTodaySentCount(options.meta.eventId);
    if (sentToday + recipients.length > limit) {
      return {
        ok: false,
        reason: 'DAILY_LIMIT',
        error: `Daily email quota reached (${sentToday}/${limit} sent today).`,
      };
    }

    const smtpUser = process.env.SMTP_USER!.trim();
    const senderName = (options.senderName || 'HACKX 2026 Team').replace(/["\r\n]/g, '');

    const info = await transporter.sendMail({
      from: `"${senderName}" <${smtpUser}>`,
      to: recipients.join(', '),
      replyTo: options.replyTo || undefined,
      subject: options.subject,
      html: options.html,
      text: options.text,
      attachments: options.attachments,
    });

    await db.insert(emailLogs).values({
      eventId: options.meta.eventId || null,
      teamId: options.meta.teamId || null,
      templateKey: options.meta.templateKey,
      to: recipients,
      subject: options.subject,
      status: 'sent',
      error: null,
      messageId: info.messageId || null,
      triggeredBy: options.meta.triggeredBy,
    });

    return { ok: true, messageId: info.messageId };
  } catch (error: any) {
    const errMsg = error?.message || 'Unknown SMTP error';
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
    return { ok: false, reason: 'SMTP_ERROR', error: errMsg };
  }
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
      meta: {
        eventId,
        teamId: team.teamId,
        templateKey,
        triggeredBy,
      },
    });

    if (!lastResult.ok && lastResult.reason === 'DAILY_LIMIT') {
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
