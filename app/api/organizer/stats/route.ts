import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireRole('organizer');

    const activeRows = await db
      .select()
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const activeEvent = activeRows[0];

    if (!activeEvent) {
      return NextResponse.json({
        totalTeams: 0,
        checkedIn: 0,
        remaining: 0,
        tracksData: [],
        registrationOpen: false,
      });
    }

    const [totalRows, checkedInRows, pendingRows, verifiedRows, trackRows] = await Promise.all([
      db.select({ value: count() }).from(teams).where(eq(teams.eventId, activeEvent.id)),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), eq(teams.checkedIn, true))),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), eq(teams.paymentStatus, 'pending'))),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), eq(teams.paymentStatus, 'verified'))),
      db
        .select({ track: teams.track, value: count() })
        .from(teams)
        .where(eq(teams.eventId, activeEvent.id))
        .groupBy(teams.track),
    ]);

    const totalTeams = Number(totalRows[0]?.value ?? 0);
    const checkedIn = Number(checkedInRows[0]?.value ?? 0);
    const pendingPaymentsCount = Number(pendingRows[0]?.value ?? 0);
    const verifiedPaymentsCount = Number(verifiedRows[0]?.value ?? 0);

    const tracksData = (activeEvent.tracks || []).map((t) => {
      const found = trackRows.find((a) => a.track === t.title);
      return {
        title: t.title,
        count: found ? Number(found.value) : 0,
      };
    });

    const perms = user.organizerDoc?.permissions;
    return NextResponse.json({
      eventName: activeEvent.name,
      totalTeams,
      checkedIn,
      remaining: Math.max(0, totalTeams - checkedIn),
      pendingPaymentsCount,
      verifiedPaymentsCount,
      isPaidEvent: Boolean(activeEvent.settings?.payment?.isPaid),
      tracksData,
      registrationOpen: activeEvent.settings?.registrationOpen ?? true,
      organizerName: user.name,
      duty: user.organizerDoc?.duty || 'registration_desk',
      permissions: {
        checkin: Boolean(perms?.checkin),
        viewTeams: Boolean(perms?.viewTeams),
        viewContacts: Boolean(perms?.viewContacts),
        managePayments: Boolean(perms?.managePayments),
        manageCertificates: Boolean(perms?.manageCertificates),
        judgeProjects: Boolean(perms?.judgeProjects),
      },
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to retrieve stats' }, { status: 500 });
  }
}
