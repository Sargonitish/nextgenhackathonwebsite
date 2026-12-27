import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { db, events, judgeScores, projectSubmissions, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { computeRankedTeams, rankedTeamsToResultEntries } from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const eventIdParam = request.nextUrl.searchParams.get('event');
    const eventRows = eventIdParam
      ? await db.select().from(events).where(eq(events.id, eventIdParam)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ eventId: null, ranked: [], resultEntries: [] });
    }

    const [teamRows, memberRows, subRows, scoreRows] = await Promise.all([
      db
        .select({
          id: teams.id,
          teamId: teams.teamId,
          teamName: teams.teamName,
          track: teams.track,
        })
        .from(teams)
        .where(eq(teams.eventId, event.id)),
      db
        .select({
          teamRecordId: teamMembers.teamRecordId,
          college: teamMembers.college,
        })
        .from(teamMembers)
        .where(eq(teamMembers.eventId, event.id))
        .orderBy(asc(teamMembers.order)),
      db
        .select({
          teamRecordId: projectSubmissions.teamRecordId,
          projectTitle: projectSubmissions.projectTitle,
          submittedAt: projectSubmissions.submittedAt,
        })
        .from(projectSubmissions)
        .where(eq(projectSubmissions.eventId, event.id)),
      db
        .select({
          teamRecordId: judgeScores.teamRecordId,
          weightedTotal: judgeScores.weightedTotal,
          isConflictOfInterest: judgeScores.isConflictOfInterest,
        })
        .from(judgeScores)
        .where(eq(judgeScores.eventId, event.id)),
    ]);

    const collegeByTeam = new Map<string, string>();
    for (const m of memberRows) {
      if (!collegeByTeam.has(m.teamRecordId) && m.college?.trim()) {
        collegeByTeam.set(m.teamRecordId, m.college.trim());
      }
    }

    const ranked = computeRankedTeams({
      teams: teamRows.map((t) => ({
        ...t,
        college: collegeByTeam.get(t.id) || '',
      })),
      submissions: subRows,
      scores: scoreRows,
    });

    const resultEntries = rankedTeamsToResultEntries(ranked);

    return NextResponse.json({
      eventId: event.id,
      eventName: event.name,
      ranked,
      resultEntries,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/judging/rankings error:', error);
    return NextResponse.json({ error: 'Failed to compute judge rankings' }, { status: 500 });
  }
}
