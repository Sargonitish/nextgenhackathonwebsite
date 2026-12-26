import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db, eventReviews, events } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { sanitizeCsvCell } from '@/lib/certificate';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const eventId = request.nextUrl.searchParams.get('event');
    let event = null;
    if (eventId) {
      const rows = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
      event = rows[0] || null;
    } else {
      event = await getActiveEvent({ bypassCache: true });
    }

    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const rows = await db
      .select()
      .from(eventReviews)
      .where(eq(eventReviews.eventId, event.id))
      .orderBy(desc(eventReviews.createdAt));

    const headers = [
      'Review ID',
      'Source',
      'Participant Name',
      'Participant Email',
      'Team ID',
      'Team Name',
      'College',
      'Track',
      'Overall Rating',
      'Organization Rating',
      'Mentorship Rating',
      'Venue Rating',
      'Highlights',
      'Improvements',
      'Original Feedback',
      'Edited Display Feedback',
      'Allow Public',
      'Published',
      'Featured',
      'Submitted At',
    ];

    const lines = [headers.map(sanitizeCsvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.source,
          r.participantName,
          r.participantEmail,
          r.teamId,
          r.teamName,
          r.college,
          r.track,
          String(r.overallRating),
          String(r.organizationRating),
          String(r.mentorshipRating),
          String(r.venueRating),
          r.highlights,
          r.improvements,
          r.feedback,
          r.displayFeedback || '',
          r.allowPublic ? 'yes' : 'no',
          r.published ? 'yes' : 'no',
          r.featured ? 'yes' : 'no',
          r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        ]
          .map(sanitizeCsvCell)
          .join(',')
      );
    }

    const csv = lines.join('\r\n');
    const filename = `${(event.slug || 'hackathon').replace(/[^a-z0-9-_]/gi, '_')}-reviews.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/reviews/export error:', error);
    return NextResponse.json({ error: 'Failed to export reviews' }, { status: 500 });
  }
}
