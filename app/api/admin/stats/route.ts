import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { db, events, organizers, teams } from '@/db';
import { requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');

    const eventRows = eventId
      ? await db.select().from(events).where(eq(events.id, eventId)).limit(1)
      : await db.select().from(events).where(eq(events.isActive, true)).limit(1);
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

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalRows,
      todayRows,
      checkedInRows,
      pendingOrgRows,
      recentTeams,
      trackAgg,
      timelineAgg,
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
        .select({
          day: sql<string>`to_char(${teams.createdAt}, 'YYYY-MM-DD')`,
          count: count(),
        })
        .from(teams)
        .where(and(eq(teams.eventId, event.id), gte(teams.createdAt, sevenDaysAgo)))
        .groupBy(sql`to_char(${teams.createdAt}, 'YYYY-MM-DD')`),
    ]);

    const tracksData = (event.tracks || []).map((t) => {
      const match = trackAgg.find((agg) => agg.track === t.title);
      return {
        track: t.title.split(' ')[0] || t.title,
        fullName: t.title,
        count: match ? Number(match.count) : 0,
      };
    });

    const timelineData = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      const found = timelineAgg.find((a) => a.day === key);
      timelineData.push({
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        count: found ? Number(found.count) : 0,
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
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Admin Stats Error:', error);
    return NextResponse.json({ error: 'Failed to load dashboard statistics' }, { status: 500 });
  }
}
