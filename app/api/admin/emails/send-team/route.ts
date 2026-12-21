import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, asc, count, eq, gte, sql } from 'drizzle-orm';
import { db, emailLogs, events, teamMembers, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { getMidnightIstDate, serializeTeamWithMembers } from '@/lib/dbHelpers';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const sendTeamSchema = z.object({
  teamId: z.string().min(1, 'Team ID is required'),
  templateKey: z
    .enum(['confirmation', 'reminder', 'waitlist', 'update', 'custom'])
    .default('confirmation'),
  eventId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const admin = await requireRole('admin');
    const body = await request.json();
    const parsed = sendTeamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { teamId, templateKey, eventId } = parsed.data;

    const event = eventId
      ? (await db.select().from(events).where(eq(events.id, eventId)).limit(1))[0]
      : await getActiveEvent();

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (!event.emailSettings?.enabled) {
      return NextResponse.json(
        { error: 'Email sending is disabled. Enable it in Settings → Email first.' },
        { status: 400 }
      );
    }

    const teamRows = await db
      .select()
      .from(teams)
      .where(and(eq(teams.eventId, event.id), eq(teams.teamId, teamId.toUpperCase().trim())))
      .limit(1);
    const teamRow = teamRows[0];
    if (!teamRow) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (templateKey === 'confirmation' && !isTicketAllowed(teamRow)) {
      return NextResponse.json(
        { error: 'Cannot send confirmation QR ticket while payment is pending or rejected.' },
        { status: 400 }
      );
    }

    const sinceMidnight = getMidnightIstDate();
    const sentTodayRows = await db
      .select({ value: count() })
      .from(emailLogs)
      .where(
        and(
          eq(emailLogs.eventId, event.id),
          eq(emailLogs.teamId, teamRow.teamId),
          eq(emailLogs.status, 'sent'),
          gte(emailLogs.createdAt, sinceMidnight)
        )
      );
    const sentTodayForTeam = Number(sentTodayRows[0]?.value ?? 0);

    if (sentTodayForTeam >= 3) {
      return NextResponse.json(
        { error: `Resend limit reached for ${teamRow.teamId} (max 3 per day).` },
        { status: 429 }
      );
    }

    const members = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.teamRecordId, teamRow.id))
      .orderBy(asc(teamMembers.order));
    const fullTeam = serializeTeamWithMembers(teamRow, members);

    const res = await sendTeamTemplateEmail({
      event: { ...event, _id: event.id },
      team: fullTeam,
      templateKey,
      triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
    });

    await db
      .update(teams)
      .set(
        res.ok
          ? {
              emailStatus: 'sent',
              emailSentAt: new Date(),
              emailLastError: null,
              emailSendCount: sql`${teams.emailSendCount} + 1`,
              updatedAt: new Date(),
            }
          : {
              emailStatus: 'failed',
              emailLastError: res.error || 'Send failed',
              updatedAt: new Date(),
            }
      )
      .where(eq(teams.id, teamRow.id));

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || 'Failed to send email', reason: res.reason },
        { status: res.reason === 'DAILY_LIMIT' ? 429 : 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Email sent to ${teamRow.teamName} (${teamRow.teamId})`,
      messageId: res.messageId,
    });
  } catch (error: any) {
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('POST send-team error:', error);
    return NextResponse.json({ error: 'Failed to send team email' }, { status: 500 });
  }
}
