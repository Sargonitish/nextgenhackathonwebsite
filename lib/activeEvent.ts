import { and, eq } from 'drizzle-orm';
import { db, events, type events as eventsTable } from '@/db';
import { withIdNullable } from './dbHelpers';

export type ActiveEventRecord = typeof eventsTable.$inferSelect & { _id: string };

const CACHE_TTL_MS = 30_000;

interface ActiveEventCache {
  event: ActiveEventRecord | null;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var _activeEventCache: ActiveEventCache | undefined;
}

export function invalidateActiveEventCache(): void {
  global._activeEventCache = undefined;
}

export async function getActiveEvent(options?: {
  bypassCache?: boolean;
}): Promise<ActiveEventRecord | null> {
  const bypassCache = options?.bypassCache ?? false;
  const now = Date.now();
  const cached = global._activeEventCache;
  if (!bypassCache && cached && now < cached.expiresAt) {
    return cached.event;
  }

  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
    .limit(1);

  const event = withIdNullable(rows[0]);
  global._activeEventCache = {
    event,
    expiresAt: now + CACHE_TTL_MS,
  };
  return event;
}

export default getActiveEvent;
