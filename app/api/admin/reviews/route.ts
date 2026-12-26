import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { desc, eq } from 'drizzle-orm';
import { db, eventReviews, events } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { unwrapPgError, withId } from '@/lib/dbHelpers';
import {
  adminManualReviewCreateSchema,
  computeReviewAverages,
  getReviewAvailability,
  normalizeReviewConfig,
} from '@/lib/reviews';

export const dynamic = 'force-dynamic';

async function resolveTargetEvent(eventId?: string | null) {
  if (eventId) {
    const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    return rows[0] ? withId(rows[0]) : null;
  }
  return getActiveEvent({ bypassCache: true });
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const eventId = request.nextUrl.searchParams.get('event');
    const event = await resolveTargetEvent(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const rows = await db
      .select()
      .from(eventReviews)
      .where(eq(eventReviews.eventId, event.id))
      .orderBy(desc(eventReviews.featured), desc(eventReviews.createdAt));

    const stats = computeReviewAverages(rows);
    const config = normalizeReviewConfig(event.content?.reviewConfig);
    const availability = getReviewAvailability(event, Date.now());

    return NextResponse.json({
      event: {
        id: event.id,
        _id: event.id,
        name: event.name,
        slug: event.slug,
      },
      availability,
      config,
      stats,
      reviews: rows,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/reviews error:', error);
    return NextResponse.json({ error: 'Failed to load reviews' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');

    const body = await request.json();
    const event = await resolveTargetEvent(body?.eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const parsed = adminManualReviewCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review data' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const emailLower = d.participantEmail.toLowerCase().trim();
    const canPublish = Boolean(d.allowPublic && d.published);
    const canFeature = Boolean(d.allowPublic && d.featured);

    try {
      const [created] = await db
        .insert(eventReviews)
        .values({
          eventId: event.id,
          participantName: d.participantName,
          participantEmail: emailLower,
          teamId: d.teamId,
          teamName: d.teamName,
          college: d.college,
          track: d.track,
          overallRating: d.overallRating,
          organizationRating: d.organizationRating,
          mentorshipRating: d.mentorshipRating,
          venueRating: d.venueRating,
          highlights: d.highlights,
          improvements: d.improvements,
          feedback: d.feedback,
          displayFeedback: null,
          allowPublic: d.allowPublic,
          published: canPublish,
          featured: canFeature,
          source: 'manual',
          editedAt: null,
        })
        .returning();

      try {
        revalidatePath('/review');
      } catch {}

      return NextResponse.json({ success: true, review: created }, { status: 201 });
    } catch (insertErr) {
      const pgErr = unwrapPgError(insertErr);
      if (pgErr?.code === '23505') {
        return NextResponse.json(
          { error: 'A review already exists for this email in this event edition.' },
          { status: 409 }
        );
      }
      throw insertErr;
    }
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('POST /api/admin/reviews error:', error);
    return NextResponse.json({ error: 'Failed to create manual review' }, { status: 500 });
  }
}
