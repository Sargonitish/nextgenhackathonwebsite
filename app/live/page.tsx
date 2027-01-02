import { and, count, desc, eq } from 'drizzle-orm';
import {
  db,
  announcements as announcementsTable,
  teams as teamsTable,
  projectSubmissions as projectSubmissionsTable,
  helpTickets as helpTicketsTable,
  type ScheduleItemData,
} from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import LiveStageClient, {
  type LiveAnnouncementItem,
  type LivePulseData,
} from '@/components/public/LiveStageClient';
import type { TimerState } from '@/lib/timer';

export const dynamic = 'force-dynamic';

function resolveInitialSiteOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://marvelzhack.vercel.app';
  return raw.trim().replace(/\/+$/, '');
}

export default async function LiveProjectorPage() {
  const serverNow = Date.now();
  let eventName = 'HackX 2026';
  let initialTimer: TimerState | null = null;
  let initialAnnouncements: LiveAnnouncementItem[] = [];
  let initialPulse: LivePulseData = {
    checkedInTeams: 0,
    totalTeams: 0,
    finalSubmissions: 0,
    openHelpTickets: 0,
    publishGallery: false,
    schedule: [],
  };

  try {
    const event = await getActiveEvent({ bypassCache: true });
    if (event) {
      eventName = event.name || 'HackX 2026';
      initialTimer = (event.timer as TimerState) || null;

      const [rows, totalTeamsRow, checkedInRow, finalSubRow, openTicketsRow] =
        await Promise.all([
          db
            .select({
              id: announcementsTable.id,
              message: announcementsTable.message,
              createdAt: announcementsTable.createdAt,
            })
            .from(announcementsTable)
            .where(eq(announcementsTable.eventId, event.id))
            .orderBy(desc(announcementsTable.createdAt))
            .limit(5),
          db
            .select({ value: count() })
            .from(teamsTable)
            .where(eq(teamsTable.eventId, event.id)),
          db
            .select({ value: count() })
            .from(teamsTable)
            .where(and(eq(teamsTable.eventId, event.id), eq(teamsTable.checkedIn, true))),
          db
            .select({ value: count() })
            .from(projectSubmissionsTable)
            .where(
              and(
                eq(projectSubmissionsTable.eventId, event.id),
                eq(projectSubmissionsTable.isFinal, true)
              )
            ),
          db
            .select({ value: count() })
            .from(helpTicketsTable)
            .where(
              and(
                eq(helpTicketsTable.eventId, event.id),
                eq(helpTicketsTable.status, 'open')
              )
            ),
        ]);

      initialAnnouncements = rows.map((r) => ({
        _id: r.id,
        message: r.message,
        createdAt: r.createdAt.toISOString(),
      }));

      const schedule: ScheduleItemData[] = Array.isArray(event.schedule)
        ? event.schedule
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

      initialPulse = {
        checkedInTeams: Number(checkedInRow[0]?.value ?? 0),
        totalTeams: Number(totalTeamsRow[0]?.value ?? 0),
        finalSubmissions: Number(finalSubRow[0]?.value ?? 0),
        openHelpTickets: Number(openTicketsRow[0]?.value ?? 0),
        publishGallery: Boolean(event.settings?.submissionConfig?.publishGallery),
        schedule,
      };
    }
  } catch (err) {
    console.error('Failed to SSR load live stage display:', err);
  }

  return (
    <LiveStageClient
      eventName={eventName}
      initialTimer={initialTimer}
      initialServerNow={serverNow}
      initialAnnouncements={initialAnnouncements}
      initialPulse={initialPulse}
      initialSiteOrigin={resolveInitialSiteOrigin()}
    />
  );
}
