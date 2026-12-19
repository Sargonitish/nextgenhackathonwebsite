import { NextRequest, NextResponse } from 'next/server';
import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') || 20)));
    const search = searchParams.get('search')?.trim();
    const track = searchParams.get('track')?.trim();
    const checkedInParam = searchParams.get('checkedIn');
    const emailStatusParam = searchParams.get('emailStatus')?.trim();

    const eventRows = eventId
      ? await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1)
      : await db.select({ id: events.id }).from(events).where(eq(events.isActive, true)).limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ teams: [], total: 0, pages: 0 });
    }

    const conditions = [eq(teams.eventId, event.id)];

    if (track) {
      conditions.push(eq(teams.track, track));
    }

    if (checkedInParam === 'true') {
      conditions.push(eq(teams.checkedIn, true));
    } else if (checkedInParam === 'false') {
      conditions.push(eq(teams.checkedIn, false));
    }

    if (
      emailStatusParam &&
      ['not_sent', 'queued', 'sent', 'failed'].includes(emailStatusParam)
    ) {
      conditions.push(
        eq(teams.emailStatus, emailStatusParam as 'not_sent' | 'queued' | 'sent' | 'failed')
      );
    }

    if (search) {
      const pattern = `%${search}%`;
      const memberMatches = await db
        .select({ teamRecordId: teamMembers.teamRecordId })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.eventId, event.id),
            or(ilike(teamMembers.name, pattern), ilike(teamMembers.phone, pattern))
          )
        );
      const matchedIds = memberMatches.map((m) => m.teamRecordId);

      const searchOr = [
        ilike(teams.teamName, pattern),
        ilike(teams.teamId, pattern),
        ilike(teams.leaderEmail, pattern),
      ];
      if (matchedIds.length > 0) {
        searchOr.push(inArray(teams.id, matchedIds));
      }
      conditions.push(or(...searchOr)!);
    }

    const whereClause = and(...conditions);
    const offset = (page - 1) * limit;

    const [rawTeams, totalRows] = await Promise.all([
      db
        .select()
        .from(teams)
        .where(whereClause)
        .orderBy(desc(teams.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ value: count() }).from(teams).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.value ?? 0);
    const teamIds = rawTeams.map((t) => t.id);
    const memberRows =
      teamIds.length > 0
        ? await db
            .select()
            .from(teamMembers)
            .where(inArray(teamMembers.teamRecordId, teamIds))
            .orderBy(asc(teamMembers.order))
        : [];

    const membersByTeam = new Map<string, (typeof teamMembers.$inferSelect)[]>();
    for (const m of memberRows) {
      const list = membersByTeam.get(m.teamRecordId) || [];
      list.push(m);
      membersByTeam.set(m.teamRecordId, list);
    }

    const formattedTeams = rawTeams.map((t) =>
      serializeTeamWithMembers(t, membersByTeam.get(t.id) || [])
    );

    return NextResponse.json({
      teams: formattedTeams,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Admin teams fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch teams' }, { status: 500 });
  }
}
