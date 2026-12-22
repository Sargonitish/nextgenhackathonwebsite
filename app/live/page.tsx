import { desc, eq } from 'drizzle-orm';
import { db, announcements as announcementsTable } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import LiveStageClient, {
  type LiveAnnouncementItem,
} from '@/components/public/LiveStageClient';
import type { TimerState } from '@/lib/timer';

export const dynamic = 'force-dynamic';

export default async function LiveProjectorPage() {
  const serverNow = Date.now();
  let eventName = 'HackX 2026';
  let initialTimer: TimerState | null = null;
  let initialAnnouncements: LiveAnnouncementItem[] = [];

  try {
    const event = await getActiveEvent({ bypassCache: true });
    if (event) {
      eventName = event.name || 'HackX 2026';
      initialTimer = (event.timer as TimerState) || null;

      const rows = await db
        .select({
          id: announcementsTable.id,
          message: announcementsTable.message,
          createdAt: announcementsTable.createdAt,
        })
        .from(announcementsTable)
        .where(eq(announcementsTable.eventId, event.id))
        .orderBy(desc(announcementsTable.createdAt))
        .limit(5);

      initialAnnouncements = rows.map((r) => ({
        _id: r.id,
        message: r.message,
        createdAt: r.createdAt.toISOString(),
      }));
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
    />
  );
}
