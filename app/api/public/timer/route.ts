import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, events } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');

    const rows = eventId
      ? await db
          .select({ name: events.name, timer: events.timer, isActive: events.isActive })
          .from(events)
          .where(eq(events.id, eventId))
          .limit(1)
      : await db
          .select({ name: events.name, timer: events.timer, isActive: events.isActive })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const event = rows[0];
    if (!event) {
      return NextResponse.json({
        timer: null,
        serverNow: Date.now(),
      });
    }

    return NextResponse.json({
      eventName: event.name,
      timer: event.timer,
      serverNow: Date.now(),
    });
  } catch (error) {
    console.error('Public Timer Fetch Error:', error);
    return NextResponse.json(
      { timer: null, serverNow: Date.now() },
      { status: 500 }
    );
  }
}
