import { NextRequest, NextResponse } from 'next/server';
import { and, asc, count, eq, gte, lt, ne, or, sql } from 'drizzle-orm';
import { db, emailLogs, loginLogs, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { getMidnightIstDate, serializeTeamWithMembers } from '@/lib/dbHelpers';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { isTicketAllowed } from '@/lib/payment';
import { getTrustedClientIp } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;
    if (!organizer?.permissions?.managePayments) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to send participant emails.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    if (body?.templateKey && body.templateKey !== 'confirmation') {
      return NextResponse.json(
        { error: 'Organizers can only send the confirmation email.' },
        { status: 400 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    if (!event.emailSettings?.enabled) {
      return NextResponse.json(
        { error: 'Email sending is disabled in Admin Settings.' },
        { status: 400 }
      );
    }

    const existingRows = await db
      .select({ emailStatus: teams.emailStatus, emailSendCount: teams.emailSendCount })
      .from(teams)
      .where(and(eq(teams.id, resolvedParams.id), eq(teams.eventId, event.id)))
      .limit(1);

    if (!existingRows[0]) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    const restoreStatus: 'not_sent' | 'sent' | 'failed' =
      existingRows[0].emailStatus === 'queued'
        ? existingRows[0].emailSendCount > 0
          ? 'sent'
          : 'not_sent'
        : existingRows[0].emailStatus || 'not_sent';

    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const lockedRows = await db
      .update(teams)
      .set({ emailStatus: 'queued', updatedAt: new Date() })
      .where(
        and(
          eq(teams.id, resolvedParams.id),
          eq(teams.eventId, event.id),
          or(
            ne(teams.emailStatus, 'queued'),
            and(eq(teams.emailStatus, 'queued'), lt(teams.updatedAt, staleBefore))
          )
        )
      )
      .returning();

    const lockedTeam = lockedRows[0];
    if (!lockedTeam) {
      return NextResponse.json(
        { error: 'Email dispatch already in progress for this team. Please wait.' },
        { status: 429 }
      );
    }

    try {
      if (!isTicketAllowed(lockedTeam)) {
        await db.update(teams).set({ emailStatus: restoreStatus }).where(eq(teams.id, lockedTeam.id));
        return NextResponse.json(
          { error: 'Cannot send confirmation email until payment is verified.' },
          { status: 400 }
        );
      }

      const sentTodayRows = await db
        .select({ value: count() })
        .from(emailLogs)
        .where(
          and(
            eq(emailLogs.eventId, event.id),
            eq(emailLogs.teamId, lockedTeam.teamId),
            eq(emailLogs.status, 'sent'),
            gte(emailLogs.createdAt, getMidnightIstDate())
          )
        );
      const sentCountToday = Number(sentTodayRows[0]?.value ?? 0);

      if (sentCountToday >= 3) {
        await db.update(teams).set({ emailStatus: restoreStatus }).where(eq(teams.id, lockedTeam.id));
        return NextResponse.json(
          { error: 'Daily limit of 3 confirmation emails per team reached.' },
          { status: 429 }
        );
      }

      const members = await db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.teamRecordId, lockedTeam.id))
        .orderBy(asc(teamMembers.order));
      const fullTeam = serializeTeamWithMembers(lockedTeam, members);

      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const emailRes = await Promise.race([
        sendTeamTemplateEmail({
          event,
          team: fullTeam,
          templateKey: 'confirmation',
          triggeredBy: { type: 'system', id: user.id, name: `Organizer: ${user.name}` },
        }),
        new Promise<{ ok: false; timedOut: true; error: string }>((resolve) => {
          timeoutHandle = setTimeout(
            () => resolve({ ok: false, timedOut: true, error: 'Email send timed out (25s)' }),
            25_000
          );
        }),
      ]).finally(() => {
        if (timeoutHandle !== undefined) {
          clearTimeout(timeoutHandle);
        }
      });

      if (emailRes.ok) {
        await db
          .update(teams)
          .set({
            emailStatus: 'sent',
            emailSentAt: new Date(),
            emailLastError: null,
            emailSendCount: sql`${teams.emailSendCount} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(teams.id, lockedTeam.id));

        const ip = getTrustedClientIp(request);
        const userAgent = request.headers.get('user-agent') || '';
        await db
          .insert(loginLogs)
          .values({
            username: organizer.username || user.name,
            role: 'organizer',
            ip,
            userAgent,
            success: true,
            reason: `ORGANIZER_EMAIL_RESEND:${lockedTeam.teamId}`,
          })
          .catch((err) => console.error('Failed to log organizer email resend:', err));

        return NextResponse.json({
          success: true,
          message: `Confirmation email sent to ${lockedTeam.teamName}.`,
        });
      }

      const isTimeout = 'timedOut' in emailRes && emailRes.timedOut === true;
      await db
        .update(teams)
        .set({
          emailStatus: isTimeout ? 'queued' : 'failed',
          emailLastError: emailRes.error || 'Failed to send confirmation email',
          updatedAt: new Date(),
        })
        .where(eq(teams.id, lockedTeam.id));

      return NextResponse.json(
        { error: emailRes.error || 'Failed to send confirmation email' },
        {
          status: isTimeout
            ? 504
            : 'reason' in emailRes && emailRes.reason === 'DAILY_LIMIT'
              ? 429
              : 500,
        }
      );
    } catch (innerErr) {
      await db
        .update(teams)
        .set({ emailStatus: restoreStatus })
        .where(eq(teams.id, lockedTeam.id))
        .catch(() => {});
      throw innerErr;
    }
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Organizer send email error:', error);
    return NextResponse.json({ error: 'Failed to send confirmation email' }, { status: 500 });
  }
}
