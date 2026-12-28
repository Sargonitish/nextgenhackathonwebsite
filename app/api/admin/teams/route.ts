import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db, events, teamMembers, teams } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { serializeTeamWithMembers } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');
    const rawPage = Number(searchParams.get('page') || 1);
    const rawLimit = Number(searchParams.get('limit') || 20);
    const page = Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1);
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 20));
    const search = searchParams.get('search')?.trim();
    const track = searchParams.get('track')?.trim();
    const checkedInParam = searchParams.get('checkedIn');
    const emailStatusParam = searchParams.get('emailStatus')?.trim();
    const paymentStatusParam = searchParams.get('paymentStatus')?.trim();

    const eventRows = eventId
      ? await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1)
      : await db
          .select({ id: events.id })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ teams: [], total: 0, pages: 0 });
    }

    const conditions = [eq(teams.eventId, event.id)];

    if (track) {
      conditions.push(eq(teams.track, track));
    }

    if (checkedInParam === 'true') {
      conditions.push(eq(teams.checkedIn, true));
    } else if (checkedInParam === 'false') {
      conditions.push(eq(teams.checkedIn, false));
    }

    if (
      emailStatusParam &&
      ['not_sent', 'queued', 'sent', 'failed'].includes(emailStatusParam)
    ) {
      conditions.push(
        eq(teams.emailStatus, emailStatusParam as 'not_sent' | 'queued' | 'sent' | 'failed')
      );
    }

    if (
      paymentStatusParam &&
      ['free', 'pending', 'verified', 'rejected'].includes(paymentStatusParam)
    ) {
      conditions.push(
        eq(teams.paymentStatus, paymentStatusParam as 'free' | 'pending' | 'verified' | 'rejected')
      );
    }

    if (search) {
      const pattern = `%${search}%`;
      const memberMatches = await db
        .select({ teamRecordId: teamMembers.teamRecordId })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.eventId, event.id),
            or(ilike(teamMembers.name, pattern), ilike(teamMembers.phone, pattern))
          )
        );
      const matchedIds = memberMatches.map((m) => m.teamRecordId);

      const searchOr = [
        ilike(teams.teamName, pattern),
        ilike(teams.teamId, pattern),
        ilike(teams.leaderEmail, pattern),
      ];
      if (matchedIds.length > 0) {
        searchOr.push(inArray(teams.id, matchedIds));
      }
      conditions.push(or(...searchOr)!);
    }

    const whereClause = and(...conditions);
    const offset = (page - 1) * limit;

    const [rawTeams, totalRows] = await Promise.all([
      db
        .select()
        .from(teams)
        .where(whereClause)
        .orderBy(desc(teams.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ value: count() }).from(teams).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.value ?? 0);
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

    return NextResponse.json({
      teams: formattedTeams,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin teams fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch teams' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');

    const body = await request.json().catch(() => ({}));
    const confirmText = String(body.confirmText || '').trim();
    if (confirmText !== 'DELETE ALL') {
      return NextResponse.json(
        { error: 'Confirmation required: type DELETE ALL to wipe all registrations.' },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const eventIdParam =
      typeof body.eventId === 'string' && body.eventId.trim()
        ? body.eventId.trim()
        : searchParams.get('event');

    const eventRows = eventIdParam
      ? await db
          .select({ id: events.id, name: events.name })
          .from(events)
          .where(eq(events.id, eventIdParam))
          .limit(1)
      : await db
          .select({ id: events.id, name: events.name })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const event = eventRows[0];
    if (!event) {
      return NextResponse.json({ error: 'Target event not found' }, { status: 404 });
    }

    const deleted = await db
      .delete(teams)
      .where(eq(teams.eventId, event.id))
      .returning({ id: teams.id });

    try {
      revalidatePath('/');
      revalidatePath('/certificate');
    } catch {}

    return NextResponse.json({
      ok: true,
      deletedCount: deleted.length,
      message: `Deleted ${deleted.length} registration(s) from ${event.name}.`,
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin delete all teams error:', error);
    return NextResponse.json(
      { error: 'Failed to delete all registrations' },
      { status: 500 }
    );
  }
}
