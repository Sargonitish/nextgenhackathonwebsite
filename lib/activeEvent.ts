import connectDB from './db';
import Event, { IEvent } from '@/models/Event';

const CACHE_TTL_MS = 30_000;

interface ActiveEventCache {
  event: IEvent | null;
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
}): Promise<IEvent | null> {
  const bypassCache = options?.bypassCache ?? false;
  const now = Date.now();
  const cached = global._activeEventCache;
  if (!bypassCache && cached && now < cached.expiresAt) {
    return cached.event;
  }

  await connectDB();
  const event = await Event.findOne({ isActive: true, isArchived: false }).lean<IEvent>();
  global._activeEventCache = {
    event,
    expiresAt: now + CACHE_TTL_MS,
  };
  return event;
}

export default getActiveEvent;
