import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, events } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent, invalidateActiveEventCache } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';
import {
  clearMailSenderState,
  getConfiguredMailSenders,
  getMailSendersStatus,
  sendMail,
} from '@/lib/mailer';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const patchSendersSchema = z.union([
  z.object({
    action: z.literal('clear_state'),
    senderEmail: z.string().trim().email('Valid sender email is required'),
  }),
  z.object({
    action: z.literal('update_config').optional(),
    eventId: z.string().optional(),
    activeSenderEmail: z.string().trim().email().nullable().optional(),
    autoFailover: z.boolean().optional(),
    dailyLimit: z.number().int().min(1).max(2000).optional(),
  }),
]);

const testSenderSchema = z.object({
  eventId: z.string().optional(),
  senderEmail: z.string().trim().email('Valid sender email is required'),
  testEmail: z.string().trim().email('Valid recipient test email is required'),
});

async function resolveEvent(eventId?: string | null) {
  if (eventId) {
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    return rows[0] ? withId(rows[0]) : null;
  }
  return getActiveEvent({ bypassCache: true });
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    const eventId = request.nextUrl.searchParams.get('event');
    const event = await resolveEvent(eventId);
    const status = await getMailSendersStatus(event);
    return NextResponse.json(status);
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/emails/senders error:', error);
    return NextResponse.json({ error: 'Failed to load mail senders' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireRole('admin');
    const body = await request.json();
    const parsed = patchSendersSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid sender configuration' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if ('action' in data && data.action === 'clear_state') {
      await clearMailSenderState(data.senderEmail);
      const status = await getMailSendersStatus(await resolveEvent(null));
      return NextResponse.json({ success: true, message: 'Sender state cleared', ...status });
    }

    const cfg = data as {
      eventId?: string;
      activeSenderEmail?: string | null;
      autoFailover?: boolean;
      dailyLimit?: number;
    };

    const event = await resolveEvent(cfg.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const configured = getConfiguredMailSenders();
    let nextActiveEmail = event.emailSettings?.activeSenderEmail ?? null;
    if (cfg.activeSenderEmail !== undefined) {
      if (cfg.activeSenderEmail === null) {
        nextActiveEmail = null;
      } else {
        const match = configured.find(
          (s) => s.emailLower === cfg.activeSenderEmail!.trim().toLowerCase()
        );
        if (!match) {
          return NextResponse.json(
            { error: 'Selected sender email is not configured in environment variables.' },
            { status: 400 }
          );
        }
        nextActiveEmail = match.user;
      }
    }

    const nextEmailSettings = {
      ...event.emailSettings,
      activeSenderEmail: nextActiveEmail,
      autoFailover:
        cfg.autoFailover !== undefined
          ? cfg.autoFailover
          : (event.emailSettings?.autoFailover ?? true),
      dailyLimit:
        cfg.dailyLimit !== undefined
          ? Math.min(2000, Math.max(1, cfg.dailyLimit))
          : (event.emailSettings?.dailyLimit ?? 450),
    };

    await db
      .update(events)
      .set({ emailSettings: nextEmailSettings, updatedAt: new Date() })
      .where(eq(events.id, event.id));

    invalidateActiveEventCache();

    const status = await getMailSendersStatus({ emailSettings: nextEmailSettings });
    return NextResponse.json({ success: true, ...status });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/admin/emails/senders error:', error);
    return NextResponse.json({ error: 'Failed to update sender configuration' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole('admin');
    const body = await request.json();
    const parsed = testSenderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid test request' },
        { status: 400 }
      );
    }

    const { eventId, senderEmail, testEmail } = parsed.data;
    const event = await resolveEvent(eventId);
    const eventName = event?.name || 'HackX 2026';

    // Test ONE specific sender with failover explicitly OFF
    const res = await sendMail({
      to: testEmail,
      subject: `[${eventName}] SMTP Sender Test (${senderEmail})`,
      html: `<div style="font-family:sans-serif;max-width:560px;"><h3>SMTP Sender Verification</h3><p>This test email was sent directly from <strong>${senderEmail}</strong> with automatic failover disabled.</p><p>Timestamp: ${new Date().toISOString()}</p></div>`,
      text: `SMTP Sender Verification\nThis test email was sent directly from ${senderEmail} with automatic failover disabled.\nTimestamp: ${new Date().toISOString()}`,
      senderName: event?.emailSettings?.senderName || `${eventName} Team`,
      replyTo: event?.emailSettings?.replyTo || null,
      bypassEnabledCheck: true,
      forceSenderEmail: senderEmail,
      autoFailover: false,
      meta: {
        eventId: event?.id || null,
        teamId: null,
        templateKey: 'sender_test',
        triggeredBy: {
          type: 'admin',
          id: session.id,
          name: session.name || 'Admin',
        },
      },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || 'Sender test failed', reason: res.reason },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Test email sent from ${res.senderEmail} to ${testEmail}`,
      messageId: res.messageId,
      senderEmail: res.senderEmail,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('POST /api/admin/emails/senders error:', error);
    return NextResponse.json({ error: 'Failed to test sender' }, { status: 500 });
  }
}
