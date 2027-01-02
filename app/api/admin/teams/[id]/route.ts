import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';

export const dynamic = 'force-dynamic';

async function loadTeamWithMembers(teamRow: typeof teams.$inferSelect) {
  const members = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.teamRecordId, teamRow.id))
    .orderBy(asc(teamMembers.order));
  return serializeTeamWithMembers(teamRow, members);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const rows = await db.select().from(teams).where(eq(teams.id, resolvedParams.id)).limit(1);
    const team = rows[0];
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    return NextResponse.json({ team: await loadTeamWithMembers(team) });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to retrieve team' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const admin = await requireRole('admin');

    const body = await request.json();
    const { action, reason } = body;

    if (action === 'verify') {
      const updatedRows = await db
        .update(teams)
        .set({
          paymentStatus: 'verified',
          paymentRejectionReason: null,
          paymentVerifiedBy: {
            id: admin.id,
            name: admin.name,
            at: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(teams.id, resolvedParams.id),
            inArray(teams.paymentStatus, ['pending', 'rejected'])
          )
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        const existingRows = await db.select().from(teams).where(eq(teams.id, resolvedParams.id)).limit(1);
        const existing = existingRows[0];
        if (!existing) {
          return NextResponse.json({ error: 'Team not found' }, { status: 404 });
        }
        return NextResponse.json({
          success: true,
          alreadyVerified: true,
          emailSent: false,
          team: await loadTeamWithMembers(existing),
          message: 'Payment is already verified.',
        });
      }

      const fullTeam = await loadTeamWithMembers(updated);
      let emailSent = false;
      let emailWarning: string | null = null;

      const eventRows = await db
        .select()
        .from(events)
        .where(eq(events.id, updated.eventId))
        .limit(1);
      const event = eventRows[0];

      if (!event?.emailSettings?.enabled) {
        emailWarning =
          'Payment verified, but confirmation email was not sent because Email Sending is disabled in Settings.';
      } else {
        try {
          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
          const emailRes = await Promise.race([
            sendTeamTemplateEmail({
              event: { ...event, _id: event.id },
              team: fullTeam,
              templateKey: 'confirmation',
              triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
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
              ? 'Payment verified, but confirmation email is still in flight (timed out waiting). Check email logs before resending.'
              : `Payment verified, but ticket email failed: ${emailRes.error || 'Unknown error'}. You can retry with Resend.`;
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
      const refreshed = refreshedRows[0] ? await loadTeamWithMembers(refreshedRows[0]) : fullTeam;

      scheduleActivityLogBackup(event || updated.eventId, {
        category: 'payments',
        action: 'admin_payment_verified',
        actor: `admin:${admin.name}`,
        target: updated.teamId,
        status: 'verified',
        details: `Verified payment for team "${updated.teamName}" (INR ${updated.paymentAmount})`,
      });

      return NextResponse.json({
        success: true,
        alreadyVerified: false,
        emailSent,
        emailWarning,
        team: refreshed,
      });
    }

    if (action === 'reject') {
      const cleanReason =
        String(reason || '').trim() ||
        'Payment verification failed. Please resubmit a valid UTR and screenshot.';

      const updatedRows = await db
        .update(teams)
        .set({
          paymentStatus: 'rejected',
          paymentRejectionReason: cleanReason,
          paymentVerifiedBy: null,
          updatedAt: new Date(),
        })
        .where(eq(teams.id, resolvedParams.id))
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        return NextResponse.json({ error: 'Team not found' }, { status: 404 });
      }

      scheduleActivityLogBackup(updated.eventId, {
        category: 'payments',
        action: 'admin_payment_rejected',
        actor: `admin:${admin.name}`,
        target: updated.teamId,
        status: 'rejected',
        details: `Rejected payment for team "${updated.teamName}": ${cleanReason}`,
      });

      return NextResponse.json({
        success: true,
        team: await loadTeamWithMembers(updated),
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to update team payment' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const deleted = await db
      .delete(teams)
      .where(eq(teams.id, resolvedParams.id))
      .returning({ teamName: teams.teamName, teamId: teams.teamId });

    const team = deleted[0];
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    try {
      revalidatePath('/');
      revalidatePath('/certificate');
    } catch {}

    return NextResponse.json({
      success: true,
      message: `Team "${team.teamName}" (${team.teamId}) deleted successfully`,
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to delete team' }, { status: 500 });
  }
}
