import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import {
  db,
  events,
  teams,
  projectSubmissions,
  helpTickets,
  type ScheduleItemData,
} from '@/db';
import type { TimerState } from '@/lib/timer';

export const dynamic = 'force-dynamic';

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60',
};

const EMPTY_PULSE = {
  checkedInTeams: 0,
  totalTeams: 0,
  finalSubmissions: 0,
  openHelpTickets: 0,
  publishGallery: false,
  schedule: [] as ScheduleItemData[],
  timer: null as TimerState | null,
};

export async function GET() {
  try {
    const activeEvents = await db
      .select({
        id: events.id,
        settings: events.settings,
        schedule: events.schedule,
        timer: events.timer,
      })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const activeEvent = activeEvents[0];
    if (!activeEvent) {
      return NextResponse.json(EMPTY_PULSE, { headers: PUBLIC_CACHE_HEADERS });
    }

    const [totalTeamsRow, checkedInRow, finalSubRow, openTicketsRow] = await Promise.all([
      db.select({ value: count() }).from(teams).where(eq(teams.eventId, activeEvent.id)),
      db
        .select({ value: count() })
        .from(teams)
        .where(and(eq(teams.eventId, activeEvent.id), eq(teams.checkedIn, true))),
      db
        .select({ value: count() })
        .from(projectSubmissions)
        .where(
          and(
            eq(projectSubmissions.eventId, activeEvent.id),
            eq(projectSubmissions.isFinal, true)
          )
        ),
      db
        .select({ value: count() })
        .from(helpTickets)
        .where(
          and(eq(helpTickets.eventId, activeEvent.id), eq(helpTickets.status, 'open'))
        ),
    ]);

    const schedule: ScheduleItemData[] = Array.isArray(activeEvent.schedule)
      ? activeEvent.schedule
          .map((item, idx) => ({
            _id: item._id,
            day: String(item.day || ''),
            time: String(item.time || ''),
            title: String(item.title || ''),
            description: String(item.description || ''),
            order: typeof item.order === 'number' ? item.order : idx,
          }))
          .sort((a, b) => a.order - b.order)
      : [];

    const publishGallery = Boolean(activeEvent.settings?.submissionConfig?.publishGallery);

    return NextResponse.json(
      {
        checkedInTeams: Number(checkedInRow[0]?.value ?? 0),
        totalTeams: Number(totalTeamsRow[0]?.value ?? 0),
        finalSubmissions: Number(finalSubRow[0]?.value ?? 0),
        openHelpTickets: Number(openTicketsRow[0]?.value ?? 0),
        publishGallery,
        schedule,
        timer: (activeEvent.timer as TimerState) || null,
      },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Public Live Pulse error:', error);
    return NextResponse.json(EMPTY_PULSE, { status: 500 });
  }
}
