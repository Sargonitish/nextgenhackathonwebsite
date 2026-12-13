import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import Team from '@/models/Team';
import { requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENT_FIELDS = new Set([
  'name',
  'slug',
  'isActive',
  'isArchived',
  'teamIdPrefix',
  'branding',
  'content',
  'settings',
  'emailSettings',
  'timer',
  'coordinators',
  'tracks',
  'schedule',
  'prizes',
  'sponsors',
  'gallery',
  'faqs',
  'createdAt',
  'updatedAt',
]);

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
    await connectDB();

    const fieldsParam = request.nextUrl.searchParams.get('fields');
    if (fieldsParam) {
      const requested = fieldsParam
        .split(',')
        .map((f) => f.trim())
        .filter((f) => ALLOWED_EVENT_FIELDS.has(f));
      if (requested.length > 0) {
        const event = await Event.findById(params.id).select(requested.join(' ')).lean();
        if (!event) {
          return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
        }
        return NextResponse.json({ event });
      }
    }

    const event = await Event.findById(params.id).lean();
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const teamsCount = await Team.countDocuments({ eventId: event._id });

    return NextResponse.json({
      event: {
        ...event,
        teamsCount,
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
    await connectDB();

    const body = await request.json();
    const { section, data } = body;

    const event = await Event.findById(params.id);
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

    if (section === 'branding') {
      event.branding = { ...event.branding, ...data };
      if (data.name) event.name = data.name;
      if (data.teamIdPrefix) event.teamIdPrefix = data.teamIdPrefix.toUpperCase();
    } else if (section === 'content') {
      event.content = { ...event.content, ...data };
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
      event.settings = { ...event.settings, ...data };
    } else if (section === 'emailSettings') {
      event.emailSettings = {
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
      // List sections
      (event as any)[section] = data;
    } else if (section === 'archive') {
      event.isArchived = data.isArchived ?? true;
      if (event.isArchived) {
        event.isActive = false; // Cannot be active if archived
      }
    } else {
      return NextResponse.json({ error: `Unknown section: ${section}` }, { status: 400 });
    }

    await event.save();
    invalidateActiveEventCache();

    // Invalidate Next.js cache so public pages update immediately on refresh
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
      event,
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
    await connectDB();

    const event = await Event.findById(params.id);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    // Must be archived
    if (!event.isArchived) {
      return NextResponse.json(
        { error: 'Cannot delete an active or unarchived event. Archive it first.' },
        { status: 400 }
      );
    }

    // Must have 0 teams
    const teamsCount = await Team.countDocuments({ eventId: event._id });
    if (teamsCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete edition with ${teamsCount} registered teams.` },
        { status: 400 }
      );
    }

    await Event.deleteOne({ _id: event._id });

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
