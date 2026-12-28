import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, events, type EventTimer } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { timerActionSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const validation = timerActionSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid timer action parameters' },
        { status: 400 }
      );
    }

    const { eventId, action, value, scheduledStart } = validation.data;
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const timer: EventTimer = event.timer
      ? { ...event.timer }
      : {
          scheduledStart: null,
          durationMs: 86400000,
          status: 'not_started',
          startedAt: null,
          pausedAt: null,
          totalPausedMs: 0,
        };

    const now = new Date();

    switch (action) {
      case 'start':
        timer.status = 'running';
        timer.startedAt = now.toISOString();
        timer.pausedAt = null;
        timer.totalPausedMs = 0;
        break;

      case 'pause':
        if (timer.status !== 'running') {
          return NextResponse.json(
            { error: 'Cannot pause timer: timer is not running.' },
            { status: 400 }
          );
        }
        timer.status = 'paused';
        timer.pausedAt = now.toISOString();
        break;

      case 'resume':
        if (timer.status !== 'paused') {
          return NextResponse.json(
            { error: 'Cannot resume timer: timer is not paused.' },
            { status: 400 }
          );
        }
        if (timer.pausedAt) {
          timer.totalPausedMs += now.getTime() - new Date(timer.pausedAt).getTime();
        }
        timer.status = 'running';
        timer.pausedAt = null;
        break;

      case 'extend':
        if (!value || value <= 0) {
          return NextResponse.json(
            { error: 'Please specify a positive extension duration in milliseconds.' },
            { status: 400 }
          );
        }
        timer.durationMs += value;
        break;

      case 'end':
        timer.status = 'ended';
        break;

      case 'reset':
        timer.status = 'not_started';
        timer.startedAt = null;
        timer.pausedAt = null;
        timer.totalPausedMs = 0;
        break;

      case 'schedule':
        if (scheduledStart) {
          const parsedDate = new Date(scheduledStart);
          if (Number.isNaN(parsedDate.getTime())) {
            return NextResponse.json(
              { error: 'Invalid scheduledStart date format.' },
              { status: 400 }
            );
          }
          timer.scheduledStart = parsedDate.toISOString();
        }
        if (value && value > 0) {
          timer.durationMs = value;
        }
        break;

      default:
        return NextResponse.json({ error: 'Unsupported timer action' }, { status: 400 });
    }

    await db
      .update(events)
      .set({ timer, updatedAt: new Date() })
      .where(eq(events.id, event.id));

    invalidateActiveEventCache();
    try {
      revalidatePath('/');
      revalidatePath('/live');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({
      success: true,
      message: `Timer action "${action}" executed successfully.`,
      timer,
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Timer action error:', error);
    return NextResponse.json({ error: 'Failed to update timer state' }, { status: 500 });
  }
}
