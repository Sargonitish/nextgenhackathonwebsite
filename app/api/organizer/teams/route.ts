import { NextRequest, NextResponse } from 'next/server';
import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { toOrganizerTeamView } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;

    if (!organizer?.permissions?.viewTeams) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to view teams.' },
        { status: 403 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const track = searchParams.get('track')?.trim() || '';
    const status = searchParams.get('status')?.trim() || 'all';
    const paymentStatus = searchParams.get('paymentStatus')?.trim() || 'all';
    const rawPage = parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
    const page = Math.max(1, Number.isFinite(rawPage) ? rawPage : 1);
    const limit = Math.min(50, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 20));
    const offset = (page - 1) * limit;

    const conditions = [eq(teams.eventId, event.id)];

    if (track && track !== 'all') {
      conditions.push(eq(teams.track, track));
    }

    if (status === 'checkedIn') {
      conditions.push(eq(teams.checkedIn, true));
    } else if (status === 'pending') {
      conditions.push(eq(teams.checkedIn, false));
    }

    if (organizer.permissions?.managePayments && paymentStatus && paymentStatus !== 'all') {
      if (['free', 'pending', 'verified', 'rejected'].includes(paymentStatus)) {
        conditions.push(
          eq(teams.paymentStatus, paymentStatus as 'free' | 'pending' | 'verified' | 'rejected')
        );
      }
    }

    if (search) {
      const pattern = `%${search}%`;
      const memberMatches = await db
        .select({ teamRecordId: teamMembers.teamRecordId })
        .from(teamMembers)
        .where(and(eq(teamMembers.eventId, event.id), ilike(teamMembers.name, pattern)));
      const matchedIds = memberMatches.map((m) => m.teamRecordId);

      const searchOr = [ilike(teams.teamId, pattern), ilike(teams.teamName, pattern)];
      if (matchedIds.length > 0) {
        searchOr.push(inArray(teams.id, matchedIds));
      }
      if (organizer.permissions?.managePayments) {
        searchOr.push(ilike(teams.paymentRef, pattern));
        searchOr.push(ilike(teams.leaderEmail, pattern));
      }
      conditions.push(or(...searchOr)!);
    }

    const whereClause = and(...conditions);

    const [totalRows, rawTeams, allEventTeams, allEventMembers] = await Promise.all([
      db.select({ value: count() }).from(teams).where(whereClause),
      db
        .select()
        .from(teams)
        .where(whereClause)
        .orderBy(desc(teams.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ id: teams.id, track: teams.track }).from(teams).where(eq(teams.eventId, event.id)),
      db.select({ teamRecordId: teamMembers.teamRecordId }).from(teamMembers).where(eq(teamMembers.eventId, event.id)),
    ]);

    const total = Number(totalRows[0]?.value ?? 0);
    const pageTeamIds = rawTeams.map((t) => t.id);
    const pageMembers =
      pageTeamIds.length > 0
        ? await db
            .select()
            .from(teamMembers)
            .where(inArray(teamMembers.teamRecordId, pageTeamIds))
            .orderBy(asc(teamMembers.order))
        : [];

    const membersByTeam = new Map<string, (typeof teamMembers.$inferSelect)[]>();
    for (const m of pageMembers) {
      const list = membersByTeam.get(m.teamRecordId) || [];
      list.push(m);
      membersByTeam.set(m.teamRecordId, list);
    }

    const formattedTeams = rawTeams.map((t) =>
      toOrganizerTeamView(
        serializeTeamWithMembers(t, membersByTeam.get(t.id) || []),
        organizer.permissions
      )
    );

    const memberCountByTeam = new Map<string, number>();
    for (const m of allEventMembers) {
      memberCountByTeam.set(m.teamRecordId, (memberCountByTeam.get(m.teamRecordId) || 0) + 1);
    }

    const aggMap = new Map<string, { teamCount: number; participantCount: number }>();
    let overallTeamsCount = 0;
    for (const row of allEventTeams) {
      const key = String(row.track || '').trim();
      if (!key) continue;
      const cur = aggMap.get(key) || { teamCount: 0, participantCount: 0 };
      cur.teamCount += 1;
      cur.participantCount += memberCountByTeam.get(row.id) || 0;
      aggMap.set(key, cur);
      overallTeamsCount += 1;
    }

    const configuredTracks = Array.isArray(event.tracks)
      ? [...event.tracks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      : [];

    const seenTracks = new Set<string>();
    const trackStats: { title: string; teamCount: number; participantCount: number }[] = [];

    for (const t of configuredTracks) {
      const title = t.title?.trim();
      if (!title || seenTracks.has(title)) continue;
      seenTracks.add(title);
      const counts = aggMap.get(title) || { teamCount: 0, participantCount: 0 };
      trackStats.push({
        title,
        teamCount: counts.teamCount,
        participantCount: counts.participantCount,
      });
    }

    aggMap.forEach((counts, title) => {
      if (!seenTracks.has(title)) {
        seenTracks.add(title);
        trackStats.push({
          title,
          teamCount: counts.teamCount,
          participantCount: counts.participantCount,
        });
      }
    });

    return NextResponse.json({
      teams: formattedTeams,
      trackStats,
      overallTeamsCount,
      permissions: {
        checkin: Boolean(organizer.permissions?.checkin),
        viewTeams: Boolean(organizer.permissions?.viewTeams),
        viewContacts: Boolean(organizer.permissions?.viewContacts),
        managePayments: Boolean(organizer.permissions?.managePayments),
        manageCertificates: Boolean(organizer.permissions?.manageCertificates),
        judgeProjects: Boolean(organizer.permissions?.judgeProjects),
      },
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/organizer/teams error:', error);
    return NextResponse.json(
      { error: 'Failed to load teams' },
      { status: 500 }
    );
  }
}
