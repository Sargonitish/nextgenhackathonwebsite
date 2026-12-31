import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, asc, eq } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { getEffectivePaymentStatus, isTicketAllowed } from '@/lib/payment';
import { normalizeQrDesign } from '@/lib/visualQr';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get('teamId');
    const token = searchParams.get('token');

    if (!teamId || !token) {
      return NextResponse.json(
        { error: 'Missing team identifier or verification token' },
        { status: 400 }
      );
    }

    const activeEvents = await db
      .select({ id: events.id, name: events.name, branding: events.branding })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const activeEvent = activeEvents[0];
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event' }, { status: 404 });
    }

    const teamRows = await db
      .select()
      .from(teams)
      .where(and(eq(teams.eventId, activeEvent.id), eq(teams.teamId, teamId.toUpperCase().trim())))
      .limit(1);

    const team = teamRows[0];
    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    const tokenBuf = Buffer.from(token.trim());
    const expectedBuf = Buffer.from(team.checkinToken);

    if (
      tokenBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(tokenBuf, expectedBuf)
    ) {
      return NextResponse.json({ error: 'Invalid verification token' }, { status: 403 });
    }

    if (!isTicketAllowed(team)) {
      return NextResponse.json(
        {
          error: 'QR ticket is locked until payment verification is completed by the admin.',
          paymentStatus: getEffectivePaymentStatus(team),
          paymentAmount: team.paymentAmount ?? 0,
          paymentRejectionReason: team.paymentRejectionReason || null,
        },
        { status: 403 }
      );
    }

    const members = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.teamRecordId, team.id))
      .orderBy(asc(teamMembers.order));

    return NextResponse.json({
      eventName: activeEvent.name || 'HACKX 2026',
      eventLogoUrl: activeEvent.branding?.logoUrl || null,
      qrDesign: normalizeQrDesign(activeEvent.branding?.qrDesign),
      team: {
        teamId: team.teamId,
        teamName: team.teamName,
        track: team.track,
        checkedIn: team.checkedIn,
        paymentStatus: getEffectivePaymentStatus(team),
        members: members.map((m) => ({
          name: m.name,
          college: m.college,
          department: m.department,
          year: m.year,
          registerNumber: m.registerNumber || '',
          isLeader: m.isLeader,
        })),
      },
    });
  } catch (error) {
    console.error('Team Lookup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
