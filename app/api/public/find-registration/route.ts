import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp } from '@/lib/requestIp';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { getEffectivePaymentStatus, isTicketAllowed } from '@/lib/payment';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);

    const rateCheck = await checkRateLimit(`find-reg:${ip}`, 15, 10 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many search attempts. Please wait 10 minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    const { leaderEmail, phone, googleToken } = body as {
      leaderEmail?: unknown;
      phone?: unknown;
      googleToken?: unknown;
    };
    const rawGoogleToken = typeof googleToken === 'string' ? googleToken.trim() : '';

    const activeEvents = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const activeEvent = activeEvents[0];
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    let team: typeof teams.$inferSelect | null = null;

    if (rawGoogleToken || (!leaderEmail && !phone)) {
      let verifiedUser;
      try {
        verifiedUser = await resolveVerifiedStudent(rawGoogleToken || null);
      } catch (err: any) {
        if (err instanceof GoogleTokenError) {
          return NextResponse.json(
            { error: err.message, code: err.code },
            { status: err.status }
          );
        }
        throw err;
      }

      if (!verifiedUser.emailVerified) {
        return NextResponse.json(
          { error: 'Your Google account email is not verified.' },
          { status: 403 }
        );
      }

      const memberMatches = await db
        .select({ teamRecordId: teamMembers.teamRecordId })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.eventId, activeEvent.id),
            eq(teamMembers.email, verifiedUser.email)
          )
        );
      const matchedTeamIds = memberMatches.map((m) => m.teamRecordId);

      const conditions = [
        eq(teams.leaderGoogleId, verifiedUser.googleId),
        eq(teams.leaderEmail, verifiedUser.email),
      ];
      if (matchedTeamIds.length > 0) {
        conditions.push(inArray(teams.id, matchedTeamIds));
      }

      const rows = await db
        .select()
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), or(...conditions)))
        .limit(1);
      team = rows[0] ?? null;
    } else if (leaderEmail && phone) {
      const cleanEmail = String(leaderEmail).toLowerCase().trim();
      const cleanPhone = String(phone).trim();

      const candidateRows = await db
        .select()
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), eq(teams.leaderEmail, cleanEmail)))
        .limit(1);
      const candidate = candidateRows[0];

      if (candidate) {
        const phoneMatch = await db
          .select({ id: teamMembers.id })
          .from(teamMembers)
          .where(
            and(
              eq(teamMembers.teamRecordId, candidate.id),
              eq(teamMembers.isLeader, true),
              eq(teamMembers.phone, cleanPhone)
            )
          )
          .limit(1);
        if (phoneMatch[0]) {
          team = candidate;
        }
      }
    } else {
      return NextResponse.json(
        { error: 'Provide a valid Google ID token or leader email and phone number.' },
        { status: 400 }
      );
    }

    if (!team) {
      return NextResponse.json(
        { error: 'No matching team ticket found.' },
        { status: 404 }
      );
    }

    const paymentStatus = getEffectivePaymentStatus(team);

    if (!isTicketAllowed(team)) {
      return NextResponse.json({
        success: true,
        teamId: team.teamId,
        teamName: team.teamName,
        paymentStatus,
        paymentAmount: team.paymentAmount ?? 0,
        paymentRejectionReason: team.paymentRejectionReason || null,
      });
    }

    return NextResponse.json({
      success: true,
      teamId: team.teamId,
      teamName: team.teamName,
      paymentStatus,
      token: team.checkinToken,
    });
  } catch (error) {
    console.error('Find registration error:', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
