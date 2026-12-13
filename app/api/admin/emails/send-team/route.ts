import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import Team from '@/models/Team';
import EmailLog, { getMidnightIstDate } from '@/models/EmailLog';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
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
        { error: parsed.error.errors[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { teamId, templateKey, eventId } = parsed.data;
    await connectDB();

    const event = eventId ? await Event.findById(eventId).lean() : await getActiveEvent();
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (!event.emailSettings?.enabled) {
      return NextResponse.json(
        { error: 'Email sending is disabled. Enable it in Settings → Email first.' },
        { status: 400 }
      );
    }

    const team = await Team.findOne({
      eventId: event._id,
      teamId: teamId.toUpperCase().trim(),
    });
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (templateKey === 'confirmation' && !isTicketAllowed(team)) {
      return NextResponse.json(
        { error: 'Cannot send confirmation QR ticket while payment is pending or rejected.' },
        { status: 400 }
      );
    }

    // Limit resends to max 3 per team per day
    const sinceMidnight = getMidnightIstDate();
    const sentTodayForTeam = await EmailLog.countDocuments({
      eventId: event._id,
      teamId: team.teamId,
      status: 'sent',
      createdAt: { $gte: sinceMidnight },
    });
    if (sentTodayForTeam >= 3) {
      return NextResponse.json(
        { error: `Resend limit reached for ${team.teamId} (max 3 per day).` },
        { status: 429 }
      );
    }

    const res = await sendTeamTemplateEmail({
      event,
      team,
      templateKey,
      triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
    });

    await Team.updateOne(
      { _id: team._id },
      res.ok
        ? {
            $set: { emailStatus: 'sent', emailSentAt: new Date(), emailLastError: null },
            $inc: { emailSendCount: 1 },
          }
        : {
            $set: { emailStatus: 'failed', emailLastError: res.error || 'Send failed' },
          }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || 'Failed to send email', reason: res.reason },
        { status: res.reason === 'DAILY_LIMIT' ? 429 : 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Email sent to ${team.teamId}`,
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
