import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db, helpTickets } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireRole('staff');
    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ tickets: [] });
    }

    const rows = await db
      .select()
      .from(helpTickets)
      .where(eq(helpTickets.eventId, event.id))
      .orderBy(desc(helpTickets.createdAt))
      .limit(100);

    return NextResponse.json({ tickets: rows });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/organizer/help-tickets error:', error);
    return NextResponse.json({ error: 'Failed to load help queue' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireRole('staff');
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || typeof body.ticketId !== 'string') {
      return NextResponse.json({ error: 'Ticket ID is required' }, { status: 400 });
    }

    const action = body.action;
    const now = new Date();

    if (action === 'claim') {
      const [updated] = await db
        .update(helpTickets)
        .set({
          status: 'claimed',
          claimedById: user.id,
          claimedByName: user.name,
          claimedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(helpTickets.id, body.ticketId),
            eq(helpTickets.eventId, activeEvent.id),
            eq(helpTickets.status, 'open')
          )
        )
        .returning();

      if (!updated) {
        return NextResponse.json(
          { error: 'Ticket was already claimed or resolved by another organizer.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: true, ticket: updated });
    }

    if (action === 'resolve') {
      const [updated] = await db
        .update(helpTickets)
        .set({
          status: 'resolved',
          claimedById: user.id,
          claimedByName: user.name,
          resolvedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(helpTickets.id, body.ticketId),
            eq(helpTickets.eventId, activeEvent.id),
            inArray(helpTickets.status, ['open', 'claimed'])
          )
        )
        .returning();

      if (!updated) {
        return NextResponse.json({ error: 'Ticket not found or already resolved.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, ticket: updated });
    }

    if (action === 'reopen') {
      const [updated] = await db
        .update(helpTickets)
        .set({
          status: 'open',
          claimedById: null,
          claimedByName: null,
          claimedAt: null,
          resolvedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(helpTickets.id, body.ticketId),
            eq(helpTickets.eventId, activeEvent.id)
          )
        )
        .returning();

      if (!updated) {
        return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, ticket: updated });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/organizer/help-tickets error:', error);
    return NextResponse.json({ error: 'Failed to update ticket' }, { status: 500 });
  }
}
