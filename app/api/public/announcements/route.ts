import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, announcements, events } from '@/db';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60',
};

export async function GET() {
  try {
    const activeEvents = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const activeEvent = activeEvents[0];
    if (!activeEvent) {
      return NextResponse.json({ announcements: [] }, { headers: PUBLIC_CACHE_HEADERS });
    }

    const rows = await db
      .select()
      .from(announcements)
      .where(eq(announcements.eventId, activeEvent.id))
      .orderBy(desc(announcements.createdAt))
      .limit(5);

    return NextResponse.json({ announcements: withIds(rows) }, { headers: PUBLIC_CACHE_HEADERS });
  } catch (error) {
    console.error('Public Announcements error:', error);
    return NextResponse.json({ announcements: [] }, { status: 500 });
  }
}
