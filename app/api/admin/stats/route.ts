import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq, gte } from 'drizzle-orm';
import { db, events, organizers, teams } from '@/db';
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

    return NextResponse.json({
      totalTeams: Number(totalRows[0]?.value ?? 0),
      todayTeams: Number(todayRows[0]?.value ?? 0),
      checkedInTeams: Number(checkedInRows[0]?.value ?? 0),
      registrationOpen: event.settings?.registrationOpen ?? true,
      pendingOrganizers: Number(pendingOrgRows[0]?.value ?? 0),
      tracksData,
      timelineData,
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
