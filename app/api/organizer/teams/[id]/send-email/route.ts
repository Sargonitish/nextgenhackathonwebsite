import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Team from '@/models/Team';
import EmailLog, { getMidnightIstDate } from '@/models/EmailLog';
import LoginLog from '@/models/LoginLog';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { sendTeamTemplateEmail } from '@/lib/mailer';
import { isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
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

    await connectDB();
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

    // Atomic in-flight lock prevents concurrent repeat clicks from bypassing the daily limit
    const lockedPrev = await Team.findOneAndUpdate(
      {
        _id: params.id,
        eventId: event._id,
        emailStatus: { $ne: 'queued' },
      },
      { $set: { emailStatus: 'queued' } },
      { new: false }
    ).lean();

    if (!lockedPrev) {
      const existing = await Team.findOne({ _id: params.id, eventId: event._id })
        .select('emailStatus')
        .lean();
      if (!existing) {
        return NextResponse.json({ error: 'Team not found' }, { status: 404 });
      }
      return NextResponse.json(
        { error: 'Email dispatch already in progress for this team. Please wait.' },
        { status: 429 }
      );
    }

    const restoreStatus = lockedPrev.emailStatus || 'not_sent';

    try {
      if (!isTicketAllowed(lockedPrev)) {
        await Team.updateOne({ _id: lockedPrev._id }, { $set: { emailStatus: restoreStatus } });
        return NextResponse.json(
          { error: 'Cannot send confirmation email until payment is verified.' },
          { status: 400 }
        );
      }

      const sentCountToday = await EmailLog.countDocuments({
        eventId: event._id,
        teamId: lockedPrev.teamId,
        status: 'sent',
        createdAt: { $gte: getMidnightIstDate() },
      });

      if (sentCountToday >= 3) {
        await Team.updateOne({ _id: lockedPrev._id }, { $set: { emailStatus: restoreStatus } });
        return NextResponse.json(
          { error: 'Daily limit of 3 confirmation emails per team reached.' },
          { status: 429 }
        );
      }

      const emailRes = await Promise.race([
        sendTeamTemplateEmail({
          event,
          team: lockedPrev,
          templateKey: 'confirmation',
          triggeredBy: { type: 'system', id: user.id, name: `Organizer: ${user.name}` },
        }),
        new Promise<{ ok: false; error: string }>((resolve) =>
          setTimeout(() => resolve({ ok: false, error: 'Email send timed out (8s)' }), 8000)
        ),
      ]);

      if (emailRes.ok) {
        await Team.updateOne(
          { _id: lockedPrev._id },
          {
            $set: {
              emailStatus: 'sent',
              emailSentAt: new Date(),
              emailLastError: null,
            },
            $inc: { emailSendCount: 1 },
          }
        );

        const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
        const userAgent = request.headers.get('user-agent') || '';
        await LoginLog.create({
          username: organizer.username || user.name,
          role: 'organizer',
          ip,
          userAgent,
          success: true,
          reason: `ORGANIZER_EMAIL_RESEND:${lockedPrev.teamId}`,
        }).catch((err) => console.error('Failed to log organizer email resend:', err));

        return NextResponse.json({
          success: true,
          message: `Confirmation email sent to ${lockedPrev.teamName}.`,
        });
      }

      await Team.updateOne(
        { _id: lockedPrev._id },
        {
          $set: {
            emailStatus: 'failed',
            emailLastError: emailRes.error || 'Failed to send confirmation email',
          },
        }
      );

      return NextResponse.json(
        { error: emailRes.error || 'Failed to send confirmation email' },
        { status: 'reason' in emailRes && emailRes.reason === 'DAILY_LIMIT' ? 429 : 500 }
      );
    } catch (innerErr) {
      await Team.updateOne({ _id: lockedPrev._id }, { $set: { emailStatus: restoreStatus } }).catch(
        () => {}
      );
      throw innerErr;
    }
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    console.error('Organizer send email error:', error);
    return NextResponse.json({ error: 'Failed to send confirmation email' }, { status: 500 });
  }
}
