import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { db, events, judgeScores, organizers, projectSubmissions, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getIstDateKey, getIstDayBounds } from '@/lib/istTime';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');

    const eventRows = eventId
      ? await db.select().from(events).where(eq(events.id, eventId)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({
        totalTeams: 0,
        todayTeams: 0,
        checkedInTeams: 0,
        registrationOpen: false,
        pendingOrganizers: 0,
        tracksData: [],
        timelineData: [],
        funnelData: [],
        topColleges: [],
        hourlyCheckins: [],
        recentTeams: [],
        timer: null,
      });
    }

    const now = new Date();
    const { startUtc: todayStart } = getIstDayBounds(now);
    const { startUtc: sevenDaysStart } = getIstDayBounds(
      new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000)
    );

    const [
      totalRows,
      todayRows,
      checkedInRows,
      verifiedPaymentRows,
      submittedRows,
      judgedScoreRows,
      leaderCollegeRows,
      checkedInTimeRows,
      pendingOrgRows,
      recentTeams,
      trackAgg,
      recentCreatedRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(teams).where(eq(teams.eventId, event.id)),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), gte(teams.createdAt, todayStart))),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), eq(teams.checkedIn, true))),
      db
        .select({ value: count() })
        .from(teams)
        .where(
          and(eq(teams.eventId, event.id), inArray(teams.paymentStatus, ['free', 'verified']))
        ),
      db
        .select({ value: count() })
        .from(projectSubmissions)
        .where(eq(projectSubmissions.eventId, event.id)),
      db
        .select({ teamRecordId: judgeScores.teamRecordId })
        .from(judgeScores)
        .where(and(eq(judgeScores.eventId, event.id), eq(judgeScores.isConflictOfInterest, false))),
      db
        .select({ college: teamMembers.college })
        .from(teamMembers)
        .where(and(eq(teamMembers.eventId, event.id), eq(teamMembers.isLeader, true))),
      db
        .select({ checkedInAt: teams.checkedInAt })
        .from(teams)
        .where(
          and(
            eq(teams.eventId, event.id),
            eq(teams.checkedIn, true),
            isNotNull(teams.checkedInAt)
          )
        ),
      db.select({ value: count() }).from(organizers).where(eq(organizers.status, 'pending')),
      db
        .select({
          id: teams.id,
          teamId: teams.teamId,
          teamName: teams.teamName,
          track: teams.track,
          leaderEmail: teams.leaderEmail,
          checkedIn: teams.checkedIn,
          createdAt: teams.createdAt,
        })
        .from(teams)
        .where(eq(teams.eventId, event.id))
        .orderBy(desc(teams.createdAt))
        .limit(5),
      db
        .select({ track: teams.track, count: count() })
        .from(teams)
        .where(eq(teams.eventId, event.id))
        .groupBy(teams.track),
      db
        .select({ createdAt: teams.createdAt })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), gte(teams.createdAt, sevenDaysStart))),
    ]);

    const tracksData = (event.tracks || []).map((t) => {
      const match = trackAgg.find((agg) => agg.track === t.title);
      return {
        track: t.title.split(' ')[0] || t.title,
        fullName: t.title,
        count: match ? Number(match.count) : 0,
      };
    });

    const countsByIstDay = new Map<string, number>();
    for (const row of recentCreatedRows) {
      const key = getIstDateKey(row.createdAt);
      if (key) {
        countsByIstDay.set(key, (countsByIstDay.get(key) ?? 0) + 1);
      }
    }

    const timelineData = [];
    for (let i = 6; i >= 0; i--) {
      const bucketDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = getIstDateKey(bucketDate);
      timelineData.push({
        date: bucketDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'Asia/Kolkata',
        }),
        count: countsByIstDay.get(key) ?? 0,
      });
    }

    const totalTeamsCount = Number(totalRows[0]?.value ?? 0);
    const verifiedTeamsCount = Number(verifiedPaymentRows[0]?.value ?? 0);
    const checkedInTeamsCount = Number(checkedInRows[0]?.value ?? 0);
    const submittedTeamsCount = Number(submittedRows[0]?.value ?? 0);
    const judgedTeamsCount = new Set(judgedScoreRows.map((r) => r.teamRecordId)).size;

    const funnelData = [
      { stage: 'Registered', count: totalTeamsCount },
      { stage: 'Verified / Free', count: verifiedTeamsCount },
      { stage: 'Checked In', count: checkedInTeamsCount },
      { stage: 'Submitted', count: submittedTeamsCount },
      { stage: 'Judged', count: judgedTeamsCount },
    ];

    const collegeCounts = new Map<string, number>();
    for (const row of leaderCollegeRows) {
      const name = (row.college || '').trim();
      if (!name) continue;
      collegeCounts.set(name, (collegeCounts.get(name) ?? 0) + 1);
    }
    const topColleges = Array.from(collegeCounts.entries())
      .map(([college, countVal]) => ({ college, count: countVal }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const hourlyBuckets = new Map<string, number>();
    for (const row of checkedInTimeRows) {
      if (!row.checkedInAt) continue;
      const d = new Date(row.checkedInAt);
      const hourLabel = d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      });
      hourlyBuckets.set(hourLabel, (hourlyBuckets.get(hourLabel) ?? 0) + 1);
    }
    const hourlyCheckins = Array.from(hourlyBuckets.entries()).map(([hour, countVal]) => ({
      hour,
      count: countVal,
    }));

    return NextResponse.json({
      totalTeams: totalTeamsCount,
      todayTeams: Number(todayRows[0]?.value ?? 0),
      checkedInTeams: checkedInTeamsCount,
      registrationOpen: event.settings?.registrationOpen ?? true,
      pendingOrganizers: Number(pendingOrgRows[0]?.value ?? 0),
      tracksData,
      timelineData,
      funnelData,
      topColleges,
      hourlyCheckins,
      recentTeams: recentTeams.map((t) => ({ ...t, _id: t.id })),
      timer: event.timer,
      eventName: event.name,
      eventId: event.id,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin Stats Error:', error);
    return NextResponse.json({ error: 'Failed to load dashboard statistics' }, { status: 500 });
  }
}
