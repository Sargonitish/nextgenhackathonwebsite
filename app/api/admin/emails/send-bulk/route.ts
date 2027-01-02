import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, asc, count, eq, gt, inArray, lt, ne, notInArray, or, sql } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { getTodaySentCount, serializeTeamWithMembers } from '@/lib/dbHelpers';
import { sendTeamTemplateEmail } from '@/lib/mailer';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const sendBulkSchema = z.object({
  eventId: z.string().optional(),
  templateKey: z
    .enum(['confirmation', 'reminder', 'waitlist', 'update', 'custom'])
    .default('confirmation'),
  filter: z.string().default('not_sent'),
  teamIds: z.array(z.string()).optional(),
  dryRun: z.boolean().optional().default(false),
  afterTeamId: z.string().trim().min(1).optional(),
});

function buildTeamConditions(
  eventId: string,
  filter: string,
  teamIds: string[] | undefined,
  templateKey: string,
  staleBefore: Date
) {
  const conditions = [eq(teams.eventId, eventId)];

  if (filter === 'selected' && teamIds && teamIds.length > 0) {
    conditions.push(
      inArray(
        teams.teamId,
        teamIds.map((id) => id.toUpperCase().trim())
      )
    );
  } else if (filter === 'not_sent') {
    conditions.push(
      or(
        inArray(teams.emailStatus, ['not_sent', 'failed']),
        and(eq(teams.emailStatus, 'queued'), lt(teams.updatedAt, staleBefore))
      )!
    );
  } else if (filter === 'failed') {
    conditions.push(eq(teams.emailStatus, 'failed'));
  } else if (filter === 'checked_in') {
    conditions.push(eq(teams.checkedIn, true));
  } else if (filter === 'not_checked_in') {
    conditions.push(eq(teams.checkedIn, false));
  } else if (filter.startsWith('track:')) {
    conditions.push(eq(teams.track, filter.slice('track:'.length)));
  }

  if (templateKey === 'confirmation') {
    conditions.push(notInArray(teams.paymentStatus, ['pending', 'rejected']));
  }

  return conditions;
}

function buildEligibleQueueCondition(templateKey: string, staleBefore: Date) {
  const staleQueued = and(eq(teams.emailStatus, 'queued'), lt(teams.updatedAt, staleBefore));
  return templateKey === 'confirmation'
    ? or(notInArray(teams.emailStatus, ['sent', 'queued']), staleQueued)!
    : or(ne(teams.emailStatus, 'queued'), staleQueued)!;
}

export async function POST(request: NextRequest) {
  let lockedEventId: string | null = null;
  const pendingRestore = new Map<string, 'not_sent' | 'sent' | 'failed'>();
  try {
    const admin = await requireRole('admin');
    const body = await request.json();
    const parsed = sendBulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid bulk request' },
        { status: 400 }
      );
    }

    const { eventId, templateKey, filter, teamIds, dryRun, afterTeamId } = parsed.data;

    const event = eventId
      ? (await db.select().from(events).where(eq(events.id, eventId)).limit(1))[0]
      : await getActiveEvent({ bypassCache: true });

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const emailSettings = event.emailSettings || {
      enabled: false,
      recipients: 'leader',
      dailyLimit: 450,
    };

    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const baseConditions = buildTeamConditions(event.id, filter, teamIds, templateKey, staleBefore);

    if (dryRun) {
      const dryRunConditions = [
        ...baseConditions,
        buildEligibleQueueCondition(templateKey, staleBefore),
      ];
      if (afterTeamId) {
        dryRunConditions.push(gt(teams.id, afterTeamId));
      }

      const matchingTeams = await db
        .select({ id: teams.id })
        .from(teams)
        .where(and(...dryRunConditions));

      const recipientsMode = emailSettings.recipients || 'leader';
      let estimatedEmails = matchingTeams.length;

      if (recipientsMode === 'all_members' && matchingTeams.length > 0) {
        const matchedIds = matchingTeams.map((t) => t.id);
        const memberCountRows = await db
          .select({ value: count() })
          .from(teamMembers)
          .where(inArray(teamMembers.teamRecordId, matchedIds));
        estimatedEmails = Number(memberCountRows[0]?.value ?? matchingTeams.length);
      }

      const sentToday = await getTodaySentCount(event.id);
      const dailyLimit = emailSettings.dailyLimit ?? 450;
      return NextResponse.json({
        dryRun: true,
        teamCount: matchingTeams.length,
        estimatedEmails,
        remainingQuota: Math.max(0, dailyLimit - sentToday),
        sentToday,
        dailyLimit,
      });
    }

    if (!emailSettings.enabled) {
      return NextResponse.json(
        { error: 'Email sending is disabled. Enable it in Settings > Email first.' },
        { status: 400 }
      );
    }

    const fiveMinAgoIso = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const nowIso = new Date().toISOString();
    const lockedRows = await db
      .update(events)
      .set({
        bulkEmailJob: { running: true, startedBy: admin.name, startedAt: nowIso },
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(events.id, event.id),
          sql`(coalesce((${events.bulkEmailJob}->>'running')::boolean, false) = false OR coalesce(${events.bulkEmailJob}->>'startedAt', '') <= ${fiveMinAgoIso})`
        )
      )
      .returning();

    if (!lockedRows[0]) {
      return NextResponse.json(
        { error: 'A bulk email job is already running. Please wait for it to finish.' },
        { status: 409 }
      );
    }
    lockedEventId = event.id;

    const claimConditions = [
      ...baseConditions,
      buildEligibleQueueCondition(templateKey, staleBefore),
    ];
    if (afterTeamId) {
      claimConditions.push(gt(teams.id, afterTeamId));
    }

    const candidates = await db
      .select()
      .from(teams)
      .where(and(...claimConditions))
      .orderBy(asc(teams.id))
      .limit(10);

    const batchTeams: Array<{
      team: ReturnType<typeof serializeTeamWithMembers>;
      previousEmailStatus: 'not_sent' | 'sent' | 'failed';
    }> = [];
    for (const candidate of candidates) {
      const claimed = await db
        .update(teams)
        .set({ emailStatus: 'queued', updatedAt: new Date() })
        .where(
          and(
            eq(teams.id, candidate.id),
            or(
              ne(teams.emailStatus, 'queued'),
              and(eq(teams.emailStatus, 'queued'), lt(teams.updatedAt, staleBefore))
            )
          )
        )
        .returning();

      if (claimed[0]) {
        const restoreStatus: 'not_sent' | 'sent' | 'failed' =
          candidate.emailStatus === 'queued'
            ? candidate.emailSendCount > 0
              ? 'sent'
              : 'not_sent'
            : candidate.emailStatus;
        pendingRestore.set(claimed[0].id, restoreStatus);

        const members = await db
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.teamRecordId, claimed[0].id))
          .orderBy(asc(teamMembers.order));
        batchTeams.push({
          team: serializeTeamWithMembers(claimed[0], members),
          previousEmailStatus: restoreStatus,
        });
      }
    }

    let sent = 0;
    let failed = 0;
    let dailyLimitReached = false;
    let lastProcessedTeamUuid: string | null = null;

    for (let i = 0; i < batchTeams.length; i++) {
      const { team, previousEmailStatus } = batchTeams[i];
      if (dailyLimitReached) {
        await db
          .update(teams)
          .set({ emailStatus: previousEmailStatus, updatedAt: new Date() })
          .where(eq(teams.id, team.id));
        pendingRestore.delete(team.id);
        continue;
      }

      lastProcessedTeamUuid = team.id;

      const res = await sendTeamTemplateEmail({
        event: { ...event, _id: event.id },
        team,
        templateKey,
        triggeredBy: { type: 'admin', id: admin.id, name: admin.name },
      });

      if (res.ok) {
        sent += 1;
        await db
          .update(teams)
          .set({
            emailStatus: 'sent',
            emailSentAt: new Date(),
            emailLastError: null,
            emailSendCount: sql`${teams.emailSendCount} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(teams.id, team.id));
        pendingRestore.delete(team.id);
      } else if (res.reason === 'DAILY_LIMIT') {
        dailyLimitReached = true;
        await db
          .update(teams)
          .set({
            emailStatus: 'failed',
            emailLastError: res.error || 'Daily limit reached',
            updatedAt: new Date(),
          })
          .where(eq(teams.id, team.id));
        pendingRestore.delete(team.id);
      } else {
        failed += 1;
        await db
          .update(teams)
          .set({
            emailStatus: 'failed',
            emailLastError: res.error || 'Send failed',
            updatedAt: new Date(),
          })
          .where(eq(teams.id, team.id));
        pendingRestore.delete(team.id);
      }

      if (i < batchTeams.length - 1 && !dailyLimitReached) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    let remaining = 0;
    let nextCursor: string | null = null;

    if (lastProcessedTeamUuid) {
      const remainingConditions = [
        ...baseConditions,
        buildEligibleQueueCondition(templateKey, staleBefore),
        gt(teams.id, lastProcessedTeamUuid),
      ];
      const remainingRows = await db
        .select({ value: count() })
        .from(teams)
        .where(and(...remainingConditions));
      remaining = Number(remainingRows[0]?.value ?? 0);
      nextCursor = remaining > 0 ? lastProcessedTeamUuid : null;
    }

    return NextResponse.json({
      success: true,
      sent,
      failed,
      remaining,
      nextCursor,
      dailyLimitReached,
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('POST send-bulk error:', error);
    return NextResponse.json({ error: 'Bulk send failed' }, { status: 500 });
  } finally {
    if (pendingRestore.size > 0) {
      await Promise.all(
        Array.from(pendingRestore.entries()).map(([teamRecordId, restoreStatus]) =>
          db
            .update(teams)
            .set({ emailStatus: restoreStatus, updatedAt: new Date() })
            .where(and(eq(teams.id, teamRecordId), eq(teams.emailStatus, 'queued')))
            .catch(() => {})
        )
      );
    }
    if (lockedEventId) {
      await db
        .update(events)
        .set({ bulkEmailJob: { running: false, startedBy: null, startedAt: null } })
        .where(eq(events.id, lockedEventId))
        .catch(() => {});
    }
  }
}
