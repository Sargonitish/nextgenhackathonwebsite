import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, loginLogs, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { toOrganizerTeamView } from '@/lib/permissions';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import { getTrustedClientIp } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

function getRequestMeta(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get('user-agent') || '';
  return { ip, userAgent };
}

async function loadTeamWithMembers(teamRow: typeof teams.$inferSelect) {
  const members = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.teamRecordId, teamRow.id))
    .orderBy(asc(teamMembers.order));
  return serializeTeamWithMembers(teamRow, members);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;
    if (!organizer?.permissions?.managePayments) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to verify or reject payments.' },
        { status: 403 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const body = await request.json();
    const { action, reason } = body;
    const { ip, userAgent } = getRequestMeta(request);

    if (action === 'verify') {
      const updatedRows = await db
        .update(teams)
        .set({
          paymentStatus: 'verified',
          paymentRejectionReason: null,
          paymentVerifiedBy: {
            id: user.id,
            name: user.name,
            at: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(teams.id, resolvedParams.id),
            eq(teams.eventId, event.id),
            inArray(teams.paymentStatus, ['pending', 'rejected'])
          )
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        const existingRows = await db
          .select()
          .from(teams)
          .where(and(eq(teams.id, resolvedParams.id), eq(teams.eventId, event.id)))
          .limit(1);
        const existing = existingRows[0];
        if (!existing) {
          return NextResponse.json({ error: 'Team not found' }, { status: 404 });
        }
        const existingFull = await loadTeamWithMembers(existing);
        return NextResponse.json({
          success: true,
          alreadyVerified: true,
          emailSent: false,
          team: toOrganizerTeamView(existingFull, organizer.permissions),
          message: 'Payment is already verified.',
        });
      }

      await db
        .insert(loginLogs)
        .values({
          username: organizer.username || user.name,
          role: 'organizer',
          ip,
          userAgent,
          success: true,
          reason: `ORGANIZER_PAYMENT_VERIFY:${updated.teamId}`,
        })
        .catch((err) => console.error('Failed to log organizer verify:', err));

      const fullTeam = await loadTeamWithMembers(updated);
      let emailSent = false;
      let emailWarning: string | null = null;

      if (!event.emailSettings?.enabled) {
        emailWarning =
          'Payment verified, but confirmation email was not sent because Email Sending is disabled in Settings.';
      } else {
        try {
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
            emailSent = true;
            await db
              .update(teams)
              .set({
                emailStatus: 'sent',
                emailSentAt: new Date(),
                emailLastError: null,
                emailSendCount: sql`${teams.emailSendCount} + 1`,
                updatedAt: new Date(),
              })
              .where(eq(teams.id, updated.id));
          } else {
            const isTimeout = 'timedOut' in emailRes && emailRes.timedOut === true;
            emailWarning = isTimeout
              ? 'Payment verified, but confirmation email is still in flight (timed out waiting).'
              : `Payment verified, but ticket email failed: ${emailRes.error || 'Unknown error'}.`;
            await db
              .update(teams)
              .set({
                emailStatus: isTimeout ? 'queued' : 'failed',
                emailLastError: emailRes.error || 'Failed to send confirmation email',
                updatedAt: new Date(),
              })
              .where(eq(teams.id, updated.id));
          }
        } catch (err: any) {
          emailWarning = `Payment verified, but ticket email failed: ${err?.message || 'Error'}`;
        }
      }

      const refreshedRows = await db.select().from(teams).where(eq(teams.id, updated.id)).limit(1);
      const refreshedFull = refreshedRows[0] ? await loadTeamWithMembers(refreshedRows[0]) : fullTeam;

      scheduleActivityLogBackup(event, {
        category: 'payments',
        action: 'organizer_payment_verified',
        actor: `organizer:${user.name}`,
        target: updated.teamId,
        status: 'verified',
        details: `Organizer verified payment for team "${updated.teamName}" (INR ${updated.paymentAmount})`,
      });

      return NextResponse.json({
        success: true,
        alreadyVerified: false,
        emailSent,
        emailWarning,
        team: toOrganizerTeamView(refreshedFull, organizer.permissions),
      });
    }

    if (action === 'reject') {
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 300)
          : 'Payment verification failed. Please resubmit a valid UTR and screenshot.';

      const updatedRows = await db
        .update(teams)
        .set({
          paymentStatus: 'rejected',
          paymentRejectionReason: cleanReason,
          paymentVerifiedBy: {
            id: user.id,
            name: user.name,
            at: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(teams.id, resolvedParams.id),
            eq(teams.eventId, event.id),
            eq(teams.paymentStatus, 'pending')
          )
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        const existingRows = await db
          .select({ id: teams.id })
          .from(teams)
          .where(and(eq(teams.id, resolvedParams.id), eq(teams.eventId, event.id)))
          .limit(1);
        if (!existingRows[0]) {
          return NextResponse.json({ error: 'Team not found' }, { status: 404 });
        }
        return NextResponse.json(
          {
            error:
              'Only pending payments can be rejected by an organizer. Corrections to verified teams require an admin.',
          },
          { status: 409 }
        );
      }

      await db
        .insert(loginLogs)
        .values({
          username: organizer.username || user.name,
          role: 'organizer',
          ip,
          userAgent,
          success: true,
          reason: `ORGANIZER_PAYMENT_REJECT:${updated.teamId}`,
        })
        .catch((err) => console.error('Failed to log organizer reject:', err));

      scheduleActivityLogBackup(event, {
        category: 'payments',
        action: 'organizer_payment_rejected',
        actor: `organizer:${user.name}`,
        target: updated.teamId,
        status: 'rejected',
        details: `Organizer rejected payment for team "${updated.teamName}": ${cleanReason}`,
      });

      const fullTeam = await loadTeamWithMembers(updated);
      return NextResponse.json({
        success: true,
        team: toOrganizerTeamView(fullTeam, organizer.permissions),
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Organizer payment update error:', error);
    return NextResponse.json({ error: 'Failed to update payment status' }, { status: 500 });
  }
}
