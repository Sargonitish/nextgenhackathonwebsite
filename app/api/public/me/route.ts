import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq, or } from 'drizzle-orm';
import { db, distributionRedemptions, helpTickets, teams, teamMembers, certificates, events } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { normalizeDistributionCheckpoints } from '@/lib/venueOps';
import { canLeaderEditRoster } from '@/lib/tier3';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch (err: any) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });

    let registration: any = null;
    if (activeEvent) {
      // Check leader match first
      const [leaderTeam] = await db
        .select()
        .from(teams)
        .where(
          and(
            eq(teams.eventId, activeEvent.id),
            or(
              eq(teams.leaderGoogleId, student.googleId),
              eq(teams.leaderEmail, student.email)
            )
          )
        )
        .limit(1);

      let matchedTeam = leaderTeam;

      // Also check if student is a non-leader member of a team
      if (!matchedTeam) {
        const [memberRow] = await db
          .select({ teamRecordId: teamMembers.teamRecordId })
          .from(teamMembers)
          .where(
            and(
              eq(teamMembers.eventId, activeEvent.id),
              eq(teamMembers.email, student.email)
            )
          )
          .limit(1);

        if (memberRow) {
          const [memberTeam] = await db
            .select()
            .from(teams)
            .where(eq(teams.id, memberRow.teamRecordId))
            .limit(1);
          matchedTeam = memberTeam;
        }
      }

      if (matchedTeam) {
        const members = await db
          .select({
            id: teamMembers.id,
            name: teamMembers.name,
            email: teamMembers.email,
            phone: teamMembers.phone,
            college: teamMembers.college,
            department: teamMembers.department,
            year: teamMembers.year,
            registerNumber: teamMembers.registerNumber,
            isLeader: teamMembers.isLeader,
            present: teamMembers.present,
          })
          .from(teamMembers)
          .where(eq(teamMembers.teamRecordId, matchedTeam.id))
          .orderBy(asc(teamMembers.order));

        const canShowToken =
          matchedTeam.paymentStatus === 'free' || matchedTeam.paymentStatus === 'verified';
        const isLeader =
          matchedTeam.leaderGoogleId === student.googleId ||
          (student.emailVerified &&
            matchedTeam.leaderEmail.toLowerCase().trim() === student.email.toLowerCase().trim());

        const [redemptionRows, ticketRows] = await Promise.all([
          db
            .select()
            .from(distributionRedemptions)
            .where(
              and(
                eq(distributionRedemptions.eventId, activeEvent.id),
                eq(distributionRedemptions.teamRecordId, matchedTeam.id)
              )
            ),
          db
            .select()
            .from(helpTickets)
            .where(
              and(
                eq(helpTickets.eventId, activeEvent.id),
                eq(helpTickets.teamRecordId, matchedTeam.id)
              )
            )
            .orderBy(desc(helpTickets.createdAt))
            .limit(5),
        ]);

        const enabledCheckpoints = normalizeDistributionCheckpoints(
          activeEvent.settings?.distributionCheckpoints
        ).filter((c) => c.enabled);
        const redemptionByKey = new Map(redemptionRows.map((r) => [r.checkpointKey, r]));

        const rosterPolicy = canLeaderEditRoster({
          allowRosterEdits: activeEvent.settings?.allowRosterEdits,
          checkedIn: matchedTeam.checkedIn,
          registrationDeadline: activeEvent.settings?.registrationDeadline,
        });

        registration = {
          teamId: matchedTeam.teamId,
          teamName: matchedTeam.teamName,
          track: matchedTeam.track,
          tableNumber: matchedTeam.tableNumber || null,
          status: 'registered',
          isLeader,
          canEditRoster: Boolean(isLeader && rosterPolicy.allowed),
          paymentStatus: matchedTeam.paymentStatus,
          paymentAmount: matchedTeam.paymentAmount,
          paymentRejectionReason: matchedTeam.paymentRejectionReason,
          checkedIn: matchedTeam.checkedIn,
          token: canShowToken ? matchedTeam.checkinToken : null,
          members,
          checkpoints: enabledCheckpoints.map((cp) => {
            const red = redemptionByKey.get(cp.key);
            return {
              key: cp.key,
              label: cp.label,
              mode: cp.mode,
              redeemed: Boolean(red),
              redeemedCount: red?.redeemedCount ?? 0,
              redeemedAt: red?.redeemedAt ? red.redeemedAt.toISOString() : null,
            };
          }),
          helpTickets: ticketRows,
        };
      }
    }

    const certRows = await db
      .select({
        certId: certificates.certId,
        memberName: certificates.memberName,
        teamName: certificates.teamName,
        track: certificates.track,
        awardLabel: certificates.awardLabel,
        verifyToken: certificates.verifyToken,
        revoked: certificates.revoked,
        issuedAt: certificates.issuedAt,
        eventName: events.name,
        eventSlug: events.slug,
      })
      .from(certificates)
      .leftJoin(events, eq(certificates.eventId, events.id))
      .where(eq(certificates.memberEmail, student.email))
      .orderBy(desc(certificates.issuedAt));

    return NextResponse.json({
      user: {
        email: student.email,
        name: student.name,
        avatar: student.avatar,
      },
      activeEvent: activeEvent
        ? { name: activeEvent.name, slug: activeEvent.slug }
        : null,
      registration,
      certificates: certRows.map((cert) => ({
        ...cert,
        awardLabel: cert.awardLabel ?? null,
      })),
    });
  } catch (error: unknown) {
    console.error('GET /api/public/me error:', error);
    return NextResponse.json(
      { error: 'Failed to load participant dashboard' },
      { status: 500 }
    );
  }
}
