import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import Team from '@/models/Team';
import { requireRole } from '@/lib/auth';
import { sendTeamTemplateEmail } from '@/lib/mailer';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');
    await connectDB();

    const team = await Team.findById(params.id).lean();
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    return NextResponse.json({ team });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to retrieve team' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = await requireRole('admin');
    await connectDB();

    const body = await request.json();
    const { action, reason } = body;

    if (action === 'verify') {
      // Atomic transition: only first change from pending/rejected -> verified triggers ticket email
      const updated = await Team.findOneAndUpdate(
        {
          _id: params.id,
          paymentStatus: { $in: ['pending', 'rejected'] },
        },
        {
          $set: {
            paymentStatus: 'verified',
            paymentRejectionReason: null,
            paymentVerifiedBy: {
              id: admin.id,
              name: admin.name,
              at: new Date(),
            },
          },
        },
        { new: true }
      );

      if (!updated) {
        const existing = await Team.findById(params.id).lean();
        if (!existing) {
          return NextResponse.json({ error: 'Team not found' }, { status: 404 });
        }
        return NextResponse.json({
          success: true,
          alreadyVerified: true,
          emailSent: false,
          team: existing,
          message: 'Payment is already verified.',
        });
      }

      let emailSent = false;
      let emailWarning: string | null = null;
      const event = await Event.findById(updated.eventId).lean();

      if (!event?.emailSettings?.enabled) {
        emailWarning =
          'Payment verified, but confirmation email was not sent because Email Sending is disabled in Settings.';
      } else {
        try {
          const emailRes = await Promise.race([
            sendTeamTemplateEmail({
              event,
              team: updated,
              templateKey: 'confirmation',
              triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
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
            emailWarning = `Payment verified, but ticket email failed: ${emailRes.error || 'Unknown error'}. You can retry with Resend.`;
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
        team: refreshed || updated,
      });
    }

    if (action === 'reject') {
      const cleanReason =
        String(reason || '').trim() ||
        'Payment verification failed. Please resubmit a valid UTR and screenshot.';

      const updated = await Team.findByIdAndUpdate(
        params.id,
        {
          $set: {
            paymentStatus: 'rejected',
            paymentRejectionReason: cleanReason,
            paymentVerifiedBy: null,
          },
        },
        { new: true }
      ).lean();

      if (!updated) {
        return NextResponse.json({ error: 'Team not found' }, { status: 404 });
      }

      return NextResponse.json({
        success: true,
        team: updated,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to update team payment' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');
    await connectDB();

    const team = await Team.findByIdAndDelete(params.id);
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: `Team "${team.teamName}" (${team.teamId}) deleted successfully`,
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to delete team' }, { status: 500 });
  }
}
