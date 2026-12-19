import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { count, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { withId } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

const EVENT_COLUMN_MAP = {
  id: events.id,
  name: events.name,
  slug: events.slug,
  isActive: events.isActive,
  isArchived: events.isArchived,
  teamIdPrefix: events.teamIdPrefix,
  branding: events.branding,
  content: events.content,
  settings: events.settings,
  emailSettings: events.emailSettings,
  timer: events.timer,
  coordinators: events.coordinators,
  tracks: events.tracks,
  schedule: events.schedule,
  prizes: events.prizes,
  sponsors: events.sponsors,
  gallery: events.gallery,
  faqs: events.faqs,
  createdAt: events.createdAt,
  updatedAt: events.updatedAt,
} as const;

function containsBase64Image(value: unknown): boolean {
  if (typeof value === 'string') {
    return /^data:image\//i.test(value.trim());
  }
  if (Array.isArray(value)) {
    return value.some(containsBase64Image);
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some(containsBase64Image);
  }
  return false;
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const fieldsParam = request.nextUrl.searchParams.get('fields');
    if (fieldsParam) {
      const requested = fieldsParam
        .split(',')
        .map((f) => f.trim())
        .filter((f): f is keyof typeof EVENT_COLUMN_MAP => f in EVENT_COLUMN_MAP);

      if (requested.length > 0) {
        const selectShape: Record<string, any> = { id: events.id };
        for (const key of requested) {
          selectShape[key] = EVENT_COLUMN_MAP[key];
        }
        const rows = await db.select(selectShape).from(events).where(eq(events.id, params.id)).limit(1);
        if (!rows[0]) {
          return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
        }
        return NextResponse.json({ event: { ...rows[0], _id: rows[0].id } });
      }
    }

    const rows = await db.select().from(events).where(eq(events.id, params.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const countRows = await db
      .select({ value: count() })
      .from(teams)
      .where(eq(teams.eventId, event.id));

    return NextResponse.json({
      event: {
        ...withId(event),
        teamsCount: Number(countRows[0]?.value ?? 0),
      },
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Fetch Event ID Error:', error);
    return NextResponse.json({ error: 'Failed to retrieve event' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const { section, data } = body;

    const rows = await db.select().from(events).where(eq(events.id, params.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    if (
      ['coordinators', 'sponsors', 'gallery', 'branding'].includes(section) &&
      containsBase64Image(data)
    ) {
      return NextResponse.json(
        { error: 'Base64 data URLs are not allowed. Upload images to Cloudinary first.' },
        { status: 400 }
      );
    }

    const updates: Partial<typeof events.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (section === 'branding') {
      updates.branding = { ...event.branding, ...data };
      if (data.name) updates.name = data.name;
      if (data.teamIdPrefix) updates.teamIdPrefix = data.teamIdPrefix.toUpperCase();
    } else if (section === 'content') {
      updates.content = { ...event.content, ...data };
    } else if (section === 'settings') {
      if (data?.payment?.isPaid) {
        const amt = Number(data.payment.amount);
        const upiId = String(data.payment.upiId || '').trim();
        const upiQrUrl = String(data.payment.upiQrUrl || '').trim();
        if (!Number.isFinite(amt) || amt <= 0 || !upiId || !upiQrUrl) {
          return NextResponse.json(
            {
              error:
                'Paid mode requires Fee Amount > 0, a valid UPI ID, and a UPI QR image.',
            },
            { status: 400 }
          );
        }
      }
      updates.settings = { ...event.settings, ...data };
    } else if (section === 'emailSettings') {
      updates.emailSettings = {
        enabled: Boolean(data.enabled),
        confirmationMode: data.confirmationMode === 'auto' ? 'auto' : 'manual',
        recipients: data.recipients === 'all_members' ? 'all_members' : 'leader',
        senderName: String(data.senderName || 'HACKX 2026 Team').trim().slice(0, 80),
        replyTo: data.replyTo ? String(data.replyTo).trim() : null,
        dailyLimit: Math.min(500, Math.max(1, Number(data.dailyLimit) || 450)),
        eventDateText: String(data.eventDateText || '').trim().slice(0, 100),
      };
    } else if (
      [
        'coordinators',
        'tracks',
        'schedule',
        'prizes',
        'sponsors',
        'gallery',
        'faqs',
      ].includes(section)
    ) {
      (updates as any)[section] = data;
    } else if (section === 'archive') {
      const nextArchived = data.isArchived ?? true;
      updates.isArchived = nextArchived;
      if (nextArchived) {
        updates.isActive = false;
      }
    } else {
      return NextResponse.json({ error: `Unknown section: ${section}` }, { status: 400 });
    }

    const updatedRows = await db
      .update(events)
      .set(updates)
      .where(eq(events.id, event.id))
      .returning();

    invalidateActiveEventCache();

    try {
      revalidatePath('/');
      revalidatePath('/register');
      revalidatePath('/live');
    } catch (e) {
      console.warn('Cache revalidation warning:', e);
    }

    return NextResponse.json({
      success: true,
      message: 'Event updated successfully',
      event: withId(updatedRows[0]),
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Patch Event Error:', error);
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireRole('admin');

    const rows = await db.select().from(events).where(eq(events.id, params.id)).limit(1);
    const event = rows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    if (!event.isArchived) {
      return NextResponse.json(
        { error: 'Cannot delete an active or unarchived event. Archive it first.' },
        { status: 400 }
      );
    }

    const countRows = await db
      .select({ value: count() })
      .from(teams)
      .where(eq(teams.eventId, event.id));
    const teamsCount = Number(countRows[0]?.value ?? 0);
    if (teamsCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete edition with ${teamsCount} registered teams.` },
        { status: 400 }
      );
    }

    await db.delete(events).where(eq(events.id, event.id));

    return NextResponse.json({
      success: true,
      message: 'Archived edition permanently deleted',
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Delete Event Error:', error);
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 });
  }
}
