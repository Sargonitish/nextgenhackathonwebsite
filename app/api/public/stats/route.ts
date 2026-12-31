import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';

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
      return NextResponse.json({ registeredTeamsCount: 0 }, { headers: PUBLIC_CACHE_HEADERS });
    }

    const countRows = await db
      .select({ value: count() })
      .from(teams)
      .where(eq(teams.eventId, activeEvent.id));

    return NextResponse.json(
      { registeredTeamsCount: Number(countRows[0]?.value ?? 0) },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Public stats error:', error);
    return NextResponse.json({ registeredTeamsCount: 0 }, { status: 500 });
  }
}
