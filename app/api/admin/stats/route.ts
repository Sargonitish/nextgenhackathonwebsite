import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { db, events, judgeScores, organizers, projectSubmissions, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getIstDateKey, getIstDayBounds } from '@/lib/istTime';

export const dynamic = 'force-dynamic';

function formatIstHourLabel(hour24: number): string {
  const normalized = ((hour24 % 24) + 24) % 24;
  const suffix = normalized >= 12 ? 'PM' : 'AM';
  const hour12 = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${String(hour12).padStart(2, '0')} ${suffix}`;
}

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

    const trimmedCollegeExpr = sql<string>`trim(${teamMembers.college})`;
    const istDayExpr = sql<string>`to_char(${teams.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
    const istHourExpr = sql<number>`extract(hour from ${teams.checkedInAt} at time zone 'Asia/Kolkata')::int`;

    const [
      summaryRows,
      trackAgg,
      topCollegeRows,
      timelineAgg,
      hourlyAgg,
      recentTeams,
    ] = await Promise.all([
      db
        .select({
          totalTeams: sql<number>`count(*)::int`,
          todayTeams: sql<number>`count(*) filter (where ${teams.createdAt} >= ${todayStart})::int`,
          checkedInTeams: sql<number>`count(*) filter (where ${teams.checkedIn} = true)::int`,
          verifiedTeams: sql<number>`count(*) filter (where ${teams.paymentStatus} in ('free', 'verified'))::int`,
          submittedTeams: sql<number>`(select count(*)::int from ${projectSubmissions} where ${projectSubmissions.eventId} = ${event.id})`,
          judgedTeams: sql<number>`(select count(distinct ${judgeScores.teamRecordId})::int from ${judgeScores} where ${judgeScores.eventId} = ${event.id} and ${judgeScores.isConflictOfInterest} = false)`,
          pendingOrganizers: sql<number>`(select count(*)::int from ${organizers} where ${organizers.status} = 'pending')`,
        })
        .from(teams)
        .where(eq(teams.eventId, event.id)),
      db
        .select({ track: teams.track, count: sql<number>`count(*)::int` })
        .from(teams)
        .where(eq(teams.eventId, event.id))
        .groupBy(teams.track),
      db
        .select({
          college: trimmedCollegeExpr,
          count: sql<number>`count(*)::int`,
        })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.eventId, event.id),
            eq(teamMembers.isLeader, true),
            sql`trim(coalesce(${teamMembers.college}, '')) <> ''`
          )
        )
        .groupBy(trimmedCollegeExpr)
        .orderBy(sql`count(*) desc`)
        .limit(8),
      db
        .select({
          dayKey: istDayExpr,
          count: sql<number>`count(*)::int`,
        })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), gte(teams.createdAt, sevenDaysStart)))
        .groupBy(istDayExpr),
      db
        .select({
          hourOfDay: istHourExpr,
          count: sql<number>`count(*)::int`,
        })
        .from(teams)
        .where(
          and(
            eq(teams.eventId, event.id),
            eq(teams.checkedIn, true),
            isNotNull(teams.checkedInAt)
          )
        )
        .groupBy(istHourExpr)
        .orderBy(istHourExpr),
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
    for (const row of timelineAgg) {
      if (row.dayKey) {
        countsByIstDay.set(row.dayKey, Number(row.count));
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

    const summary = summaryRows[0];
    const totalTeamsCount = Number(summary?.totalTeams ?? 0);
    const todayTeamsCount = Number(summary?.todayTeams ?? 0);
    const verifiedTeamsCount = Number(summary?.verifiedTeams ?? 0);
    const checkedInTeamsCount = Number(summary?.checkedInTeams ?? 0);
    const submittedTeamsCount = Number(summary?.submittedTeams ?? 0);
    const judgedTeamsCount = Number(summary?.judgedTeams ?? 0);
    const pendingOrganizersCount = Number(summary?.pendingOrganizers ?? 0);

    const funnelData = [
      { stage: 'Registered', count: totalTeamsCount },
      { stage: 'Verified / Free', count: verifiedTeamsCount },
      { stage: 'Checked In', count: checkedInTeamsCount },
      { stage: 'Submitted', count: submittedTeamsCount },
      { stage: 'Judged', count: judgedTeamsCount },
    ];

    const topColleges = topCollegeRows.map((row) => ({
      college: row.college,
      count: Number(row.count),
    }));

    const hourlyCheckins = hourlyAgg.map((row) => ({
      hour: formatIstHourLabel(Number(row.hourOfDay)),
      count: Number(row.count),
    }));

    return NextResponse.json({
      totalTeams: totalTeamsCount,
      todayTeams: todayTeamsCount,
      checkedInTeams: checkedInTeamsCount,
      registrationOpen: event.settings?.registrationOpen ?? true,
      pendingOrganizers: pendingOrganizersCount,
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
