import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { db, events, loginLogs, organizers, teamMembers, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';
import { toOrganizerTeamView } from '@/lib/permissions';
import { getEffectivePaymentStatus, isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';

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
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json(
        { authenticated: false, error: 'Unauthorized access', dashboardUrl: '/' },
        { status: 401 }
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
    const { action, teamId, token, presentMemberIds, adminOverride } = body;

    if (!teamId) {
      return NextResponse.json({ error: 'Team ID is required' }, { status: 400 });
    }

    const activeRows = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const activeEvent = activeRows[0];
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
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
      if (token) {
        const tokenBuf = Buffer.from(token.trim());
        const expectedBuf = Buffer.from(team.checkinToken);
        if (
          tokenBuf.length !== expectedBuf.length ||
          !crypto.timingSafeEqual(tokenBuf, expectedBuf)
        ) {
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

      const presentSet = new Set<string>(Array.isArray(presentMemberIds) ? presentMemberIds : []);
      await Promise.all(
        members.map((m) =>
          db
            .update(teamMembers)
            .set({ present: presentSet.has(m.id) })
            .where(eq(teamMembers.id, m.id))
        )
      );

      if (user.role === 'organizer') {
        await db
          .update(organizers)
          .set({ checkinsDone: sql`${organizers.checkinsDone} + 1` })
          .where(eq(organizers.id, user.id));
      }

      return NextResponse.json({
        success: true,
        message: `Team ${team.teamId} successfully checked in!`,
        teamId: team.teamId,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized access' }, { status: 401 });
    }
    console.error('Checkin API error:', error);
    return NextResponse.json({ error: 'Failed to process check-in' }, { status: 500 });
  }
}
