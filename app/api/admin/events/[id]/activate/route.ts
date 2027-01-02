import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, events } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    await requireRole('admin');

    const updatedEvent = await db.transaction(async (tx) => {
      const rows = await tx.select().from(events).where(eq(events.id, resolvedParams.id)).limit(1);
      const targetEvent = rows[0];
      if (!targetEvent) {
        throw new Error('EVENT_NOT_FOUND');
      }

      if (targetEvent.isArchived) {
        throw new Error('EVENT_ARCHIVED');
      }

      await tx.update(events).set({ isActive: false });
      const updatedRows = await tx
        .update(events)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(events.id, targetEvent.id))
        .returning();

      return updatedRows[0];
    });

    invalidateActiveEventCache();
    try {
      revalidatePath('/');
      revalidatePath('/register');
      revalidatePath('/live');
      revalidatePath('/results');
      revalidatePath('/certificate');
      revalidatePath('/tracks/[slug]', 'page');
    } catch {}

    return NextResponse.json({
      success: true,
      message: `Edition "${updatedEvent.name}" is now the active live event.`,
      event: withId(updatedEvent),
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'EVENT_NOT_FOUND') {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }
    if (msg === 'EVENT_ARCHIVED') {
      return NextResponse.json(
        { error: 'Cannot activate an archived event. Unarchive it first.' },
        { status: 400 }
      );
    }
    console.error('Activate Event Error:', error);
    return NextResponse.json({ error: 'Failed to activate event' }, { status: 500 });
  }
}
