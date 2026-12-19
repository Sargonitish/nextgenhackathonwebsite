import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, announcements, events } from '@/db';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const activeEvents = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const activeEvent = activeEvents[0];
    if (!activeEvent) {
      return NextResponse.json({ announcements: [] });
    }

    const rows = await db
      .select()
      .from(announcements)
      .where(eq(announcements.eventId, activeEvent.id))
      .orderBy(desc(announcements.createdAt))
      .limit(5);

    return NextResponse.json({ announcements: withIds(rows) });
  } catch (error) {
    console.error('Public Announcements error:', error);
    return NextResponse.json({ announcements: [] }, { status: 500 });
  }
}
