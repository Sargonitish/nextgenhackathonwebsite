import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, asc, eq } from 'drizzle-orm';
import { db, emailTemplates, events } from '@/db';
import { generateStyledQrPngBuffer } from '@/lib/visualQrServer';
import {
  DEFAULT_EMAIL_TEMPLATES,
  EmailTemplateKey,
  ensureDefaultTemplates,
  getTodaySentCount,
  withId,
  withIds,
} from '@/lib/dbHelpers';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { renderEmailFromTemplate } from '@/lib/emailRender';
import { isMailConfigured, sendMail } from '@/lib/mailer';
import { getSiteUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const templateKeyEnum = z.enum(['confirmation', 'reminder', 'waitlist', 'update', 'custom']);

const updateTemplateSchema = z.object({
  eventId: z.string().optional(),
  key: templateKeyEnum,
  subject: z.string().min(1, 'Subject is required').max(200),
  heading: z.string().min(1, 'Heading is required').max(200),
  bodyMarkdown: z.string().min(1, 'Body is required').max(10000),
  footerText: z.string().max(500).optional().default(''),
  bannerImageUrl: z.string().nullable().optional().default(null),
  rulesNoteMarkdown: z.string().max(4000).optional().default(''),
  sections: z.object({
    members: z.boolean(),
    track: z.boolean(),
    venue: z.boolean(),
    date: z.boolean(),
    qr: z.boolean(),
    ticketLink: z.boolean(),
    rulesNote: z.boolean(),
  }),
});

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('reset'),
    eventId: z.string().optional(),
    key: templateKeyEnum,
  }),
  z.object({
    action: z.literal('restore'),
    eventId: z.string().optional(),
    key: templateKeyEnum,
    historyIndex: z.number().int().min(0).max(4),
  }),
  z.object({
    action: z.literal('preview'),
    eventId: z.string().optional(),
    template: z.object({
      key: templateKeyEnum,
      subject: z.string().default(''),
      heading: z.string().default(''),
      bodyMarkdown: z.string().default(''),
      footerText: z.string().default(''),
      bannerImageUrl: z.string().nullable().default(null),
      rulesNoteMarkdown: z.string().default(''),
      sections: z.object({
        members: z.boolean(),
        track: z.boolean(),
        venue: z.boolean(),
        date: z.boolean(),
        qr: z.boolean(),
        ticketLink: z.boolean(),
        rulesNote: z.boolean(),
      }),
    }),
  }),
  z.object({
    action: z.literal('test_send'),
    eventId: z.string().optional(),
    key: templateKeyEnum,
    testEmail: z.string().email('Enter a valid test email address').optional(),
    templateOverride: z
      .object({
        key: templateKeyEnum,
        subject: z.string(),
        heading: z.string(),
        bodyMarkdown: z.string(),
        footerText: z.string().default(''),
        bannerImageUrl: z.string().nullable().default(null),
        rulesNoteMarkdown: z.string().default(''),
        sections: z.object({
          members: z.boolean(),
          track: z.boolean(),
          venue: z.boolean(),
          date: z.boolean(),
          qr: z.boolean(),
          ticketLink: z.boolean(),
          rulesNote: z.boolean(),
        }),
      })
      .optional(),
  }),
]);

function authErrorResponse(error: unknown) {
  const authErr = getAuthErrorStatus(error);
  if (authErr) {
    return NextResponse.json({ error: authErr.message }, { status: authErr.status });
  }
  return null;
}

async function resolveEvent(eventId?: string | null) {
  if (eventId) {
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    return rows[0] ? withId(rows[0]) : null;
  }
  return getActiveEvent({ bypassCache: true });
}

function getSampleTeam(event: any) {
  return {
    teamId: `${event?.teamIdPrefix || 'HACKX'}-0042`,
    teamName: 'Sample Builders',
    track: event?.tracks?.[0]?.title || 'Autonomous AI & Intelligent Agents',
    checkinToken: 'sample0123456789abcdef0123456789',
    members: [
      { name: 'Aarav Sharma', college: 'Tech Engineering College', isLeader: true },
      { name: 'Priya Nair', college: 'Tech Engineering College', isLeader: false },
    ],
  };
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    const eventId = new URL(request.url).searchParams.get('event');
    const event = await resolveEvent(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    await ensureDefaultTemplates(event.id);
    const templates = await db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.eventId, event.id))
      .orderBy(asc(emailTemplates.key));
    const sentToday = await getTodaySentCount(event.id);

    return NextResponse.json({
      templates: withIds(templates),
      smtpConfigured: isMailConfigured(),
      adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL ? 'configured' : null,
      sentToday,
      dailyLimit: event.emailSettings?.dailyLimit ?? 450,
      emailSettings: event.emailSettings || {
        enabled: false,
        confirmationMode: 'manual',
        recipients: 'leader',
        senderName: 'HACKX 2026 Team',
        replyTo: null,
        dailyLimit: 450,
        eventDateText: '',
      },
    });
  } catch (error: any) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error('GET email templates error:', error);
    return NextResponse.json({ error: 'Failed to load templates' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireRole('admin');
    const body = await request.json();
    const parsed = updateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid template data' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const event = await resolveEvent(data.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    await ensureDefaultTemplates(event.id);
    const existingRows = await db
      .select()
      .from(emailTemplates)
      .where(and(eq(emailTemplates.eventId, event.id), eq(emailTemplates.key, data.key)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const nextHistory = [
      {
        subject: existing.subject,
        heading: existing.heading,
        bodyMarkdown: existing.bodyMarkdown,
        footerText: existing.footerText,
        savedAt: new Date().toISOString(),
        savedBy: admin.name,
      },
      ...(existing.history || []),
    ].slice(0, 5);

    const sections = {
      ...data.sections,
      qr: data.key === 'confirmation' ? true : data.sections.qr,
    };

    const updatedRows = await db
      .update(emailTemplates)
      .set({
        subject: data.subject,
        heading: data.heading,
        bodyMarkdown: data.bodyMarkdown,
        footerText: data.footerText,
        bannerImageUrl: data.bannerImageUrl,
        rulesNoteMarkdown: data.rulesNoteMarkdown,
        sections,
        version: (existing.version || 1) + 1,
        history: nextHistory,
        updatedBy: admin.name,
        updatedAt: new Date(),
      })
      .where(eq(emailTemplates.id, existing.id))
      .returning();

    return NextResponse.json({ success: true, template: withId(updatedRows[0]) });
  } catch (error: any) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error('PATCH email template error:', error);
    return NextResponse.json({ error: 'Failed to save template' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireRole('admin');
    const body = await request.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request' },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const event = await resolveEvent(payload.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    await ensureDefaultTemplates(event.id);

    if (payload.action === 'reset') {
      const def = DEFAULT_EMAIL_TEMPLATES[payload.key as EmailTemplateKey];
      const existingRows = await db
        .select()
        .from(emailTemplates)
        .where(and(eq(emailTemplates.eventId, event.id), eq(emailTemplates.key, payload.key)))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        return NextResponse.json({ error: 'Template not found' }, { status: 404 });
      }
      const nextHistory = [
        {
          subject: existing.subject,
          heading: existing.heading,
          bodyMarkdown: existing.bodyMarkdown,
          footerText: existing.footerText,
          savedAt: new Date().toISOString(),
          savedBy: admin.name,
        },
        ...(existing.history || []),
      ].slice(0, 5);

      const updatedRows = await db
        .update(emailTemplates)
        .set({
          history: nextHistory,
          subject: def.subject,
          heading: def.heading,
          bodyMarkdown: def.bodyMarkdown,
          footerText: def.footerText,
          rulesNoteMarkdown: def.rulesNoteMarkdown,
          sections: def.sections,
          bannerImageUrl: null,
          version: (existing.version || 1) + 1,
          updatedBy: admin.name,
          updatedAt: new Date(),
        })
        .where(eq(emailTemplates.id, existing.id))
        .returning();

      return NextResponse.json({ success: true, template: withId(updatedRows[0]) });
    }

    if (payload.action === 'restore') {
      const existingRows = await db
        .select()
        .from(emailTemplates)
        .where(and(eq(emailTemplates.eventId, event.id), eq(emailTemplates.key, payload.key)))
        .limit(1);
      const existing = existingRows[0];
      if (!existing || !existing.history?.[payload.historyIndex]) {
        return NextResponse.json({ error: 'History version not found' }, { status: 404 });
      }
      const target = existing.history[payload.historyIndex];
      const nextHistory = [
        {
          subject: existing.subject,
          heading: existing.heading,
          bodyMarkdown: existing.bodyMarkdown,
          footerText: existing.footerText,
          savedAt: new Date().toISOString(),
          savedBy: admin.name,
        },
        ...(existing.history || []),
      ].slice(0, 5);

      const updatedRows = await db
        .update(emailTemplates)
        .set({
          history: nextHistory,
          subject: target.subject,
          heading: target.heading,
          bodyMarkdown: target.bodyMarkdown,
          footerText: target.footerText,
          version: (existing.version || 1) + 1,
          updatedBy: admin.name,
          updatedAt: new Date(),
        })
        .where(eq(emailTemplates.id, existing.id))
        .returning();

      return NextResponse.json({ success: true, template: withId(updatedRows[0]) });
    }

    let siteUrl: string;
    try {
      siteUrl = getSiteUrl();
    } catch {
      siteUrl = new URL(request.url).origin;
    }
    const sampleTeam = getSampleTeam(event);

    if (payload.action === 'preview') {
      const qrPng = await generateStyledQrPngBuffer({
        data: `${siteUrl}/checkin?team=${sampleTeam.teamId}&token=${sampleTeam.checkinToken}`,
        design: event.branding?.qrDesign,
        eventLogoUrl: event.branding?.logoUrl,
        size: 260,
      });
      const qrDataUrl = `data:image/png;base64,${qrPng.toString('base64')}`;
      const rendered = renderEmailFromTemplate({
        template: payload.template,
        event,
        team: sampleTeam,
        siteUrl,
        qrSrc: qrDataUrl,
      });
      return NextResponse.json({ success: true, ...rendered });
    }

    const recipient =
      payload.testEmail?.trim() ||
      process.env.ADMIN_NOTIFY_EMAIL?.trim() ||
      process.env.SMTP_USER?.trim();
    if (!recipient) {
      return NextResponse.json(
        { error: 'No destination email provided and ADMIN_NOTIFY_EMAIL is not set.' },
        { status: 400 }
      );
    }

    const dbTemplateRows = await db
      .select()
      .from(emailTemplates)
      .where(and(eq(emailTemplates.eventId, event.id), eq(emailTemplates.key, payload.key)))
      .limit(1);
    const tpl = payload.templateOverride || dbTemplateRows[0];
    if (!tpl) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const rendered = renderEmailFromTemplate({
      template: tpl,
      event,
      team: sampleTeam,
      siteUrl,
      qrSrc: 'cid:ticket-qr',
    });

    const needsQr = tpl.key === 'confirmation' || tpl.sections?.qr;
    const qrBuffer = needsQr
      ? await generateStyledQrPngBuffer({
          data: `${siteUrl}/checkin?team=${sampleTeam.teamId}&token=${sampleTeam.checkinToken}`,
          design: event.branding?.qrDesign,
          eventLogoUrl: event.branding?.logoUrl,
          size: 280,
        })
      : null;

    const sendRes = await sendMail({
      to: recipient,
      subject: `[TEST] ${rendered.subject}`,
      html: rendered.html,
      text: rendered.text,
      attachments: qrBuffer
        ? [{ filename: `${sampleTeam.teamId}-qr.png`, content: qrBuffer, cid: 'ticket-qr' }]
        : undefined,
      replyTo: event.emailSettings?.replyTo || null,
      senderName: event.emailSettings?.senderName || event.name || 'HACKX 2026 Team',
      bypassEnabledCheck: true,
      dailyLimit: event.emailSettings?.dailyLimit ?? 450,
      meta: {
        eventId: event.id,
        teamId: sampleTeam.teamId,
        templateKey: tpl.key,
        triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
      },
    });

    if (!sendRes.ok) {
      return NextResponse.json(
        { error: sendRes.error || 'Failed to send test email', reason: sendRes.reason },
        { status: sendRes.reason === 'DAILY_LIMIT' ? 429 : 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Test email sent to ${recipient}`,
      messageId: sendRes.messageId,
    });
  } catch (error: any) {
    const authRes = authErrorResponse(error);
    if (authRes) return authRes;
    console.error('POST email templates error:', error);
    return NextResponse.json({ error: 'Failed to process template action' }, { status: 500 });
  }
}
