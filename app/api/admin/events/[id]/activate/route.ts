import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { eq } from 'drizzle-orm';
import { db, events } from '@/db';
import { requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const rows = await db.select().from(events).where(eq(events.id, params.id)).limit(1);
    const targetEvent = rows[0];
    if (!targetEvent) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    if (targetEvent.isArchived) {
      return NextResponse.json(
        { error: 'Cannot activate an archived event. Unarchive it first.' },
        { status: 400 }
      );
    }

    await db.update(events).set({ isActive: false });
    const updatedRows = await db
      .update(events)
      .set({ isActive: true, updatedAt: new Date() })
      .where(eq(events.id, targetEvent.id))
      .returning();

    invalidateActiveEventCache();
    try {
      revalidatePath('/');
      revalidatePath('/register');
      revalidatePath('/live');
    } catch {}

    return NextResponse.json({
      success: true,
      message: `Edition "${targetEvent.name}" is now the active live event.`,
      event: withId(updatedRows[0]),
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Activate Event Error:', error);
    return NextResponse.json({ error: 'Failed to activate event' }, { status: 500 });
  }
}
