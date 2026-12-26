import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db, events, loginLogs, organizers, teamMembers, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { toOrganizerTeamView } from '@/lib/permissions';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import { getEffectivePaymentStatus, isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';

function isValidCheckinToken(provided: unknown, expected: string): boolean {
  if (typeof provided !== 'string') return false;
  const trimmed = provided.trim();
  if (!trimmed || !expected) return false;
  const tokenBuf = Buffer.from(trimmed);
  const expectedBuf = Buffer.from(expected);
  return (
    tokenBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(tokenBuf, expectedBuf)
  );
}

export async function GET() {
  try {
    const user = await requireRole('staff');

    const activeRows = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const activeEvent = activeRows[0];

    let totalTeams = 0;
    let checkedInTeams = 0;

    if (activeEvent) {
      const [totalRes, checkedInRes] = await Promise.all([
        db.select({ value: count() }).from(teams).where(eq(teams.eventId, activeEvent.id)),
        db
          .select({ value: count() })
          .from(teams)
          .where(and(eq(teams.eventId, activeEvent.id), eq(teams.checkedIn, true))),
      ]);
      totalTeams = Number(totalRes[0]?.value ?? 0);
      checkedInTeams = Number(checkedInRes[0]?.value ?? 0);
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
      dashboardUrl: user.role === 'admin' ? '/admin' : '/organizer',
      stats: {
        checkedIn: checkedInTeams,
        total: totalTeams,
      },
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json(
        { authenticated: false, error: authErr.message, dashboardUrl: '/' },
        { status: authErr.status }
      );
    }
    console.error('Checkin API GET error:', error);
    return NextResponse.json(
      { authenticated: false, error: 'Server error', dashboardUrl: '/' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('staff');

    if (user.role === 'organizer' && user.organizerDoc) {
      if (!user.organizerDoc.permissions?.checkin) {
        return NextResponse.json(
          { error: 'Forbidden: Check-in scanner access not granted by administrator.' },
          { status: 403 }
        );
      }
    }

    const body = await request.json();
    const { action, teamId, query, token, presentMemberIds, adminOverride } = body;

    const activeRows = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const activeEvent = activeRows[0];
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    if (action === 'search') {
      const cleanQuery = String(query || '').trim();
      if (cleanQuery.length < 2) {
        return NextResponse.json(
          { error: 'Enter at least 2 characters (Team ID, name, mobile, or email).' },
          { status: 400 }
        );
      }

      const pattern = `%${cleanQuery}%`;
      const digitsOnly = cleanQuery.replace(/\D/g, '');
      const memberConditions = [
        ilike(teamMembers.name, pattern),
        ilike(teamMembers.email, pattern),
        ilike(teamMembers.phone, pattern),
      ];
      if (digitsOnly.length >= 4 && digitsOnly !== cleanQuery) {
        memberConditions.push(ilike(teamMembers.phone, `%${digitsOnly}%`));
      }

      const memberMatches = await db
        .select({ teamRecordId: teamMembers.teamRecordId })
        .from(teamMembers)
        .where(and(eq(teamMembers.eventId, activeEvent.id), or(...memberConditions)));
      const matchedTeamIds = Array.from(new Set(memberMatches.map((m) => m.teamRecordId)));

      const teamConditions = [
        ilike(teams.teamId, pattern),
        ilike(teams.teamName, pattern),
        ilike(teams.leaderEmail, pattern),
      ];
      if (matchedTeamIds.length > 0) {
        teamConditions.push(inArray(teams.id, matchedTeamIds));
      }

      const matchedTeams = await db
        .select()
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), or(...teamConditions)))
        .orderBy(desc(teams.createdAt))
        .limit(10);

      if (matchedTeams.length === 0) {
        return NextResponse.json({ teams: [] });
      }

      const teamRecordIds = matchedTeams.map((t) => t.id);
      const allMembers = await db
        .select()
        .from(teamMembers)
        .where(inArray(teamMembers.teamRecordId, teamRecordIds))
        .orderBy(asc(teamMembers.order));

      const membersByTeam = new Map<string, (typeof teamMembers.$inferSelect)[]>();
      for (const m of allMembers) {
        const arr = membersByTeam.get(m.teamRecordId) || [];
        arr.push(m);
        membersByTeam.set(m.teamRecordId, arr);
      }

      const results = matchedTeams.map((t) => {
        const full = serializeTeamWithMembers(t, membersByTeam.get(t.id) || []);
        return user.role === 'admin'
          ? full
          : toOrganizerTeamView(full, user.organizerDoc?.permissions);
      });

      return NextResponse.json({ teams: results });
    }

    if (!teamId) {
      return NextResponse.json({ error: 'Team ID is required' }, { status: 400 });
    }

    const teamRows = await db
      .select()
      .from(teams)
      .where(and(eq(teams.eventId, activeEvent.id), eq(teams.teamId, teamId.toUpperCase().trim())))
      .limit(1);
    const team = teamRows[0];

    if (!team) {
      return NextResponse.json(
        { error: `Team "${teamId}" not found in current active hackathon.` },
        { status: 404 }
      );
    }

    const members = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.teamRecordId, team.id))
      .orderBy(asc(teamMembers.order));
    const fullTeam = serializeTeamWithMembers(team, members);

    if (action === 'lookup') {
      if (token !== undefined && token !== null && token !== '') {
        if (!isValidCheckinToken(token, team.checkinToken)) {
          return NextResponse.json({ error: 'Invalid QR verification token.' }, { status: 403 });
        }
      }

      const teamPayload =
        user.role === 'admin'
          ? fullTeam
          : toOrganizerTeamView(fullTeam, user.organizerDoc?.permissions);

      return NextResponse.json({
        team: teamPayload,
        isAlreadyCheckedIn: team.checkedIn,
        checkedInAt: team.checkedInAt,
        checkedInBy: team.checkedInBy,
      });
    }

    if (action === 'confirm') {
      if (token !== undefined && token !== null && token !== '') {
        if (!isValidCheckinToken(token, team.checkinToken)) {
          return NextResponse.json(
            { error: 'Invalid or tampered QR security token.' },
            { status: 403 }
          );
        }
      }

      const validMemberIds = new Set(members.map((m) => m.id));
      const filteredPresentIds = Array.isArray(presentMemberIds)
        ? Array.from(
            new Set(
              presentMemberIds.filter(
                (id): id is string => typeof id === 'string' && validMemberIds.has(id)
              )
            )
          )
        : [];

      if (filteredPresentIds.length === 0) {
        return NextResponse.json(
          { error: 'Select at least one team member to check in.' },
          { status: 400 }
        );
      }

      const paymentStatus = getEffectivePaymentStatus(team);
      if (!isTicketAllowed(team)) {
        if (user.role !== 'admin' || adminOverride !== true) {
          return NextResponse.json(
            {
              error: `Check-in blocked: team payment status is "${paymentStatus}". Admin verification or explicit admin override is required.`,
              code: 'PAYMENT_UNVERIFIED',
              paymentStatus,
            },
            { status: 403 }
          );
        }

        const ip =
          request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
        const userAgent = request.headers.get('user-agent') || '';
        await db
          .insert(loginLogs)
          .values({
            username: user.name,
            role: 'admin',
            ip,
            userAgent,
            success: true,
            reason: `CHECKIN_PAYMENT_OVERRIDE:${team.teamId}:${paymentStatus}`,
          })
          .catch((err) => console.error('Failed to log check-in override:', err));
      }

      const now = new Date();
      let transitionedToCheckedIn = false;
      if (!team.checkedIn) {
        const firstCheckinRows = await db
          .update(teams)
          .set({
            checkedIn: true,
            checkedInAt: now,
            checkedInBy: {
              id: user.id,
              name: user.name,
              role: user.role,
            },
            updatedAt: now,
          })
          .where(and(eq(teams.id, team.id), eq(teams.checkedIn, false)))
          .returning({ id: teams.id });
        transitionedToCheckedIn = firstCheckinRows.length > 0;
      }

      if (!transitionedToCheckedIn) {
        await db
          .update(teams)
          .set({
            checkedIn: true,
            checkedInAt: team.checkedInAt || now,
            checkedInBy: {
              id: user.id,
              name: user.name,
              role: user.role,
            },
            updatedAt: now,
          })
          .where(eq(teams.id, team.id));
      }

      const presentSet = new Set<string>(filteredPresentIds);
      await Promise.all(
        members.map((m) =>
          db
            .update(teamMembers)
            .set({ present: presentSet.has(m.id) })
            .where(eq(teamMembers.id, m.id))
        )
      );

      if (user.role === 'organizer' && transitionedToCheckedIn) {
        await db
          .update(organizers)
          .set({ checkinsDone: sql`${organizers.checkinsDone} + 1` })
          .where(eq(organizers.id, user.id));
      }

      scheduleActivityLogBackup(activeEvent, {
        category: 'checkins',
        action: 'team_checked_in',
        actor: `${user.role}:${user.name}`,
        target: team.teamId,
        status: 'checked_in',
        details: `Checked in ${filteredPresentIds.length}/${members.length} members for team "${team.teamName}"`,
      });

      return NextResponse.json({
        success: true,
        message: `Team ${team.teamId} successfully checked in!`,
        teamId: team.teamId,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Checkin API error:', error);
    return NextResponse.json({ error: 'Failed to process check-in' }, { status: 500 });
  }
}
