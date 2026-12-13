import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Team from '@/models/Team';
import LoginLog from '@/models/LoginLog';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { toOrganizerTeamView } from '@/lib/permissions';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

function getRequestMeta(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  const userAgent = request.headers.get('user-agent') || '';
  return { ip, userAgent };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;
    if (!organizer?.permissions?.managePayments) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to verify or reject payments.' },
        { status: 403 }
      );
    }

    await connectDB();
    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const body = await request.json();
    const { action, reason } = body;
    const { ip, userAgent } = getRequestMeta(request);

    if (action === 'verify') {
      const updated = await Team.findOneAndUpdate(
        {
          _id: params.id,
          eventId: event._id,
          paymentStatus: { $in: ['pending', 'rejected'] },
        },
        {
          $set: {
            paymentStatus: 'verified',
            paymentRejectionReason: null,
            paymentVerifiedBy: {
              id: user.id,
              name: user.name,
              at: new Date(),
            },
          },
        },
        { new: true }
      );

      if (!updated) {
        const existing = await Team.findOne({ _id: params.id, eventId: event._id }).lean();
        if (!existing) {
          return NextResponse.json({ error: 'Team not found' }, { status: 404 });
        }
        return NextResponse.json({
          success: true,
          alreadyVerified: true,
          emailSent: false,
          team: toOrganizerTeamView(existing, organizer.permissions),
          message: 'Payment is already verified.',
        });
      }

      await LoginLog.create({
        username: organizer.username || user.name,
        role: 'organizer',
        ip,
        userAgent,
        success: true,
        reason: `ORGANIZER_PAYMENT_VERIFY:${updated.teamId}`,
      }).catch((err) => console.error('Failed to log organizer verify:', err));

      let emailSent = false;
      let emailWarning: string | null = null;

      if (!event.emailSettings?.enabled) {
        emailWarning =
          'Payment verified, but confirmation email was not sent because Email Sending is disabled in Settings.';
      } else {
        try {
          const emailRes = await Promise.race([
            sendTeamTemplateEmail({
              event,
              team: updated,
              templateKey: 'confirmation',
              triggeredBy: { type: 'system', id: user.id, name: `Organizer: ${user.name}` },
            }),
            new Promise<{ ok: false; error: string }>((resolve) =>
              setTimeout(() => resolve({ ok: false, error: 'Email send timed out (8s)' }), 8000)
            ),
          ]);

          if (emailRes.ok) {
            emailSent = true;
            await Team.updateOne(
              { _id: updated._id },
              {
                $set: {
                  emailStatus: 'sent',
                  emailSentAt: new Date(),
                  emailLastError: null,
                },
                $inc: { emailSendCount: 1 },
              }
            );
          } else {
            emailWarning = `Payment verified, but ticket email failed: ${emailRes.error || 'Unknown error'}.`;
            await Team.updateOne(
              { _id: updated._id },
              {
                $set: {
                  emailStatus: 'failed',
                  emailLastError: emailRes.error || 'Failed to send confirmation email',
                },
              }
            );
          }
        } catch (err: any) {
          emailWarning = `Payment verified, but ticket email failed: ${err?.message || 'Error'}`;
        }
      }

      const refreshed = await Team.findById(updated._id).lean();
      return NextResponse.json({
        success: true,
        alreadyVerified: false,
        emailSent,
        emailWarning,
        team: toOrganizerTeamView(refreshed || updated, organizer.permissions),
      });
    }

    if (action === 'reject') {
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 300)
          : 'Payment verification failed. Please resubmit a valid UTR and screenshot.';

      // Organizers may reject ONLY pending teams in one atomic update; verified teams stay admin-only
      const updated = await Team.findOneAndUpdate(
        {
          _id: params.id,
          eventId: event._id,
          paymentStatus: 'pending',
        },
        {
          $set: {
            paymentStatus: 'rejected',
            paymentRejectionReason: cleanReason,
            paymentVerifiedBy: {
              id: user.id,
              name: user.name,
              at: new Date(),
            },
          },
        },
        { new: true }
      ).lean();

      if (!updated) {
        const existing = await Team.findOne({ _id: params.id, eventId: event._id }).lean();
        if (!existing) {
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

      await LoginLog.create({
        username: organizer.username || user.name,
        role: 'organizer',
        ip,
        userAgent,
        success: true,
        reason: `ORGANIZER_PAYMENT_REJECT:${updated.teamId}`,
      }).catch((err) => console.error('Failed to log organizer reject:', err));

      return NextResponse.json({
        success: true,
        team: toOrganizerTeamView(updated, organizer.permissions),
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    console.error('Organizer payment update error:', error);
    return NextResponse.json({ error: 'Failed to update payment status' }, { status: 500 });
  }
}
