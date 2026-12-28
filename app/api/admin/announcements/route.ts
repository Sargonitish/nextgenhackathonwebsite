import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { and, desc, eq } from 'drizzle-orm';
import { db, announcements, events } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withId, withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');

    const eventRows = eventId
      ? await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1)
      : await db
          .select({ id: events.id })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ announcements: [] });
    }

    const rows = await db
      .select()
      .from(announcements)
      .where(eq(announcements.eventId, event.id))
      .orderBy(desc(announcements.createdAt))
      .limit(30);

    return NextResponse.json({ announcements: withIds(rows) });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to fetch announcements' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const { eventId, message } = body;

    if (!message || !message.trim()) {
      return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
    }

    const eventRows = eventId
      ? await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1)
      : await db
          .select({ id: events.id })
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const inserted = await db
      .insert(announcements)
      .values({
        eventId: event.id,
        message: message.trim(),
      })
      .returning();

    try {
      revalidatePath('/');
    } catch {}

    return NextResponse.json({
      success: true,
      announcement: withId(inserted[0]),
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to post announcement' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Announcement ID is required' }, { status: 400 });
    }

    await db.delete(announcements).where(eq(announcements.id, id));

    try {
      revalidatePath('/');
    } catch {}

    return NextResponse.json({ success: true, message: 'Announcement deleted' });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to delete announcement' }, { status: 500 });
  }
}
