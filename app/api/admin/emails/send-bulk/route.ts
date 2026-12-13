import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import Team from '@/models/Team';
import { getTodaySentCount } from '@/models/EmailLog';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { sendTeamTemplateEmail } from '@/lib/mailer';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const sendBulkSchema = z.object({
  eventId: z.string().optional(),
  templateKey: z
    .enum(['confirmation', 'reminder', 'waitlist', 'update', 'custom'])
    .default('confirmation'),
  filter: z.string().default('not_sent'), // not_sent | failed | all | checked_in | not_checked_in | track:<name> | selected
  teamIds: z.array(z.string()).optional(),
  dryRun: z.boolean().optional().default(false),
});

function buildTeamQuery(eventId: any, filter: string, teamIds?: string[]) {
  const query: Record<string, any> = { eventId };

  if (filter === 'selected' && teamIds && teamIds.length > 0) {
    query.teamId = { $in: teamIds.map((id) => id.toUpperCase().trim()) };
  } else if (filter === 'not_sent') {
    query.emailStatus = { $in: ['not_sent', 'failed'] };
  } else if (filter === 'failed') {
    query.emailStatus = 'failed';
  } else if (filter === 'checked_in') {
    query.checkedIn = true;
  } else if (filter === 'not_checked_in') {
    query.checkedIn = false;
  } else if (filter.startsWith('track:')) {
    query.track = filter.slice('track:'.length);
  }
  return query;
}

export async function POST(request: NextRequest) {
  let lockedEventId: string | null = null;
  try {
    const admin = await requireRole('admin');
    const body = await request.json();
    const parsed = sendBulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || 'Invalid bulk request' },
        { status: 400 }
      );
    }

    const { eventId, templateKey, filter, teamIds, dryRun } = parsed.data;
    await connectDB();

    const event = eventId ? await Event.findById(eventId).lean() : await getActiveEvent();
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const emailSettings = event.emailSettings || {
      enabled: false,
      recipients: 'leader',
      dailyLimit: 450,
    };

    const query = buildTeamQuery(event._id, filter, teamIds);
    if (templateKey === 'confirmation') {
      query.paymentStatus = { $nin: ['pending', 'rejected'] };
    }

    if (dryRun) {
      const matchingTeams = await Team.find(query, { members: 1 }).lean();
      const recipientsMode = emailSettings.recipients || 'leader';
      const estimatedEmails = matchingTeams.reduce(
        (sum, t) => sum + (recipientsMode === 'all_members' ? (t.members?.length || 1) : 1),
        0
      );
      const sentToday = await getTodaySentCount(event._id);
      const dailyLimit = emailSettings.dailyLimit ?? 450;
      return NextResponse.json({
        teamCount: matchingTeams.length,
        estimatedEmails,
        remainingQuota: Math.max(0, dailyLimit - sentToday),
        sentToday,
        dailyLimit,
      });
    }

    if (!emailSettings.enabled) {
      return NextResponse.json(
        { error: 'Email sending is disabled. Enable it in Settings → Email first.' },
        { status: 400 }
      );
    }

    // Atomic bulk job lock (auto-releases after 5 minutes)
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const lockedEvent = await Event.findOneAndUpdate(
      {
        _id: event._id,
        $or: [
          { 'bulkEmailJob.running': { $ne: true } },
          { 'bulkEmailJob.startedAt': { $lte: fiveMinAgo } },
        ],
      },
      {
        $set: {
          'bulkEmailJob.running': true,
          'bulkEmailJob.startedBy': admin.name,
          'bulkEmailJob.startedAt': new Date(),
        },
      },
      { new: true }
    );

    if (!lockedEvent) {
      return NextResponse.json(
        { error: 'A bulk email job is already running. Please wait for it to finish.' },
        { status: 409 }
      );
    }
    lockedEventId = event._id.toString();

    // Process at most 10 teams per request to stay safely within Vercel Hobby 10s limit
    const batchTeams: any[] = [];
    for (let i = 0; i < 10; i++) {
      // For confirmation, atomically claim teams where emailStatus !== 'sent' and !== 'queued'
      const claimQuery =
        templateKey === 'confirmation'
          ? { ...query, emailStatus: { $nin: ['sent', 'queued'] } }
          : { ...query, emailStatus: { $ne: 'queued' } };

      const claimed = await Team.findOneAndUpdate(
        claimQuery,
        { $set: { emailStatus: 'queued' } },
        { sort: { createdAt: 1 }, new: true }
      ).lean();

      if (!claimed) break;
      batchTeams.push(claimed);
    }

    let sent = 0;
    let failed = 0;
    let dailyLimitReached = false;

    for (let i = 0; i < batchTeams.length; i++) {
      const team = batchTeams[i];
      if (dailyLimitReached) {
        // Release unclaimed queued status back to not_sent
        await Team.updateOne({ _id: team._id }, { $set: { emailStatus: 'not_sent' } });
        continue;
      }

      const res = await sendTeamTemplateEmail({
        event,
        team,
        templateKey,
        triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
      });

      if (res.ok) {
        sent += 1;
        await Team.updateOne(
          { _id: team._id },
          {
            $set: { emailStatus: 'sent', emailSentAt: new Date(), emailLastError: null },
            $inc: { emailSendCount: 1 },
          }
        );
      } else if (res.reason === 'DAILY_LIMIT') {
        dailyLimitReached = true;
        await Team.updateOne(
          { _id: team._id },
          { $set: { emailStatus: 'failed', emailLastError: res.error || 'Daily limit reached' } }
        );
      } else {
        failed += 1;
        await Team.updateOne(
          { _id: team._id },
          { $set: { emailStatus: 'failed', emailLastError: res.error || 'Send failed' } }
        );
      }

      if (i < batchTeams.length - 1 && !dailyLimitReached) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    const remainingQuery =
      templateKey === 'confirmation'
        ? { ...query, emailStatus: { $nin: ['sent', 'queued'] } }
        : query;
    const remaining =
      templateKey === 'confirmation'
        ? await Team.countDocuments(remainingQuery)
        : Math.max(0, (await Team.countDocuments(query)) - sent - failed);

    return NextResponse.json({
      success: true,
      sent,
      failed,
      remaining: dailyLimitReached ? remaining : remaining,
      dailyLimitReached,
    });
  } catch (error: any) {
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('POST send-bulk error:', error);
    return NextResponse.json({ error: 'Bulk send failed' }, { status: 500 });
  } finally {
    if (lockedEventId) {
      await Event.updateOne(
        { _id: lockedEventId },
        { $set: { 'bulkEmailJob.running': false } }
      ).catch(() => {});
    }
  }
}
