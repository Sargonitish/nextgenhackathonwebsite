import { NextRequest, NextResponse } from 'next/server';
import { asc, eq, inArray } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { exportTeamsToCsv } from '@/lib/csv';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';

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
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const rawTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.eventId, event.id))
      .orderBy(asc(teams.createdAt));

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

    const csvContent = exportTeamsToCsv(formattedTeams);
    const filename = `${event.slug || 'hackathon'}-teams-${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('CSV Export Error:', error);
    return NextResponse.json({ error: 'Failed to export CSV' }, { status: 500 });
  }
}
