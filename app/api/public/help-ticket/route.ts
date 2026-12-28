import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db, getPoolDb, helpTickets, teamMembers, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { unwrapPgError } from '@/lib/dbHelpers';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { helpTicketCreateSchema } from '@/lib/venueOps';
import { dispatchOpsWebhookInBackground } from '@/lib/opsWebhook';

export const dynamic = 'force-dynamic';

class HelpTicketError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function findStudentTeam(eventId: string, student: { googleId: string; email: string }) {
  const emailLower = student.email.toLowerCase().trim();
  const [leaderTeam] = await db
    .select()
    .from(teams)
    .where(
      and(
        eq(teams.eventId, eventId),
        or(eq(teams.leaderGoogleId, student.googleId), eq(teams.leaderEmail, emailLower))
      )
    )
    .limit(1);

  if (leaderTeam) return leaderTeam;

  const [memberRow] = await db
    .select({ teamRecordId: teamMembers.teamRecordId })
    .from(teamMembers)
    .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.email, emailLower)))
    .limit(1);

  if (!memberRow) return null;

  const [memberTeam] = await db
    .select()
    .from(teams)
    .where(eq(teams.id, memberRow.teamRecordId))
    .limit(1);
  return memberTeam || null;
}

export async function GET(request: NextRequest) {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ tickets: [] });
    }

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const team = student.emailVerified ? await findStudentTeam(activeEvent.id, student) : null;
    if (!team) {
      return NextResponse.json({ tickets: [] });
    }

    const rows = await db
      .select()
      .from(helpTickets)
      .where(and(eq(helpTickets.eventId, activeEvent.id), eq(helpTickets.teamRecordId, team.id)))
      .orderBy(desc(helpTickets.createdAt))
      .limit(10);

    return NextResponse.json({ tickets: rows });
  } catch (err) {
    console.error('GET /api/public/help-ticket error:', err);
    return NextResponse.json({ error: 'Failed to load help tickets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';
    const rl = await checkRateLimit(`help-ticket:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many help requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json({ error: 'Sign in with Google to request help.' }, { status: 401 });
    }

    if (!student.emailVerified) {
      return NextResponse.json({ error: 'Your email must be verified.' }, { status: 403 });
    }

    const team = await findStudentTeam(activeEvent.id, student);
    if (!team) {
      return NextResponse.json(
        { error: 'Only registered team members can raise a help ticket.' },
        { status: 403 }
      );
    }

    if (!team.checkedIn) {
      return NextResponse.json(
        { error: 'Your team must complete desk check-in before requesting table support.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = helpTicketCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid help request details.' },
        { status: 400 }
      );
    }

    const poolDb = getPoolDb();
    const { inserted, resolvedTable } = await poolDb.transaction(async (tx) => {
      // Lock the team row so concurrent help ticket submissions serialize cleanly
      const [lockedTeam] = await tx
        .select()
        .from(teams)
        .where(eq(teams.id, team.id))
        .for('update');

      if (!lockedTeam || !lockedTeam.checkedIn) {
        throw new HelpTicketError(
          403,
          'Your team must complete desk check-in before requesting table support.'
        );
      }

      const [activeTicket] = await tx
        .select({ id: helpTickets.id })
        .from(helpTickets)
        .where(
          and(
            eq(helpTickets.eventId, activeEvent.id),
            eq(helpTickets.teamRecordId, lockedTeam.id),
            inArray(helpTickets.status, ['open', 'claimed'])
          )
        )
        .limit(1);

      if (activeTicket) {
        throw new HelpTicketError(
          409,
          'Your team already has an active help request in the queue. Wait until it is resolved before opening another.'
        );
      }

      const table = parsed.data.tableNumber.trim() || lockedTeam.tableNumber || '';
      const [created] = await tx
        .insert(helpTickets)
        .values({
          eventId: activeEvent.id,
          teamRecordId: lockedTeam.id,
          teamId: lockedTeam.teamId,
          teamName: lockedTeam.teamName,
          tableNumber: table,
          category: parsed.data.category,
          description: parsed.data.description,
          status: 'open',
        })
        .returning();

      return { inserted: created, resolvedTable: table };
    });

    dispatchOpsWebhookInBackground(activeEvent.settings?.opsWebhook, 'helpTicketOpened', {
      eventName: activeEvent.name,
      title: `Help Ticket: ${team.teamId}${resolvedTable ? ` (Table ${resolvedTable})` : ''}`,
      summary: parsed.data.description,
      severity: 'warning',
      fields: [
        { name: 'Team', value: `${team.teamName} (${team.teamId})` },
        { name: 'Category', value: parsed.data.category },
        { name: 'Table / Bay', value: resolvedTable || 'Not set' },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        ticket: inserted,
        message: 'Help request added to the organizer queue!',
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof HelpTicketError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (unwrapPgError(err)?.code === '23505') {
      return NextResponse.json(
        {
          error:
            'Your team already has an active help request in the queue. Wait until it is resolved before opening another.',
        },
        { status: 409 }
      );
    }
    console.error('POST /api/public/help-ticket error:', err);
    return NextResponse.json({ error: 'Failed to submit help request' }, { status: 500 });
  }
}
