import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, eventReviews, teamMembers, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { unwrapPgError } from '@/lib/dbHelpers';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import {
  canDisplayReviewPublicly,
  computeReviewAverages,
  getReviewAvailability,
  normalizeReviewConfig,
  participantReviewSubmitSchema,
  toPublicReviewCard,
} from '@/lib/reviews';

export const dynamic = 'force-dynamic';

interface MatchedParticipant {
  participantName: string;
  participantEmail: string;
  teamId: string;
  teamName: string;
  college: string;
  track: string;
}

async function findRegisteredParticipant(
  eventId: string,
  normalizedEmail: string
): Promise<MatchedParticipant | null> {
  // Primary lookup: team_members row for this event (case-insensitive email)
  const memberRows = await db
    .select({
      memberName: teamMembers.name,
      memberEmail: teamMembers.email,
      college: teamMembers.college,
      teamId: teams.teamId,
      teamName: teams.teamName,
      track: teams.track,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamRecordId, teams.id))
    .where(
      and(
        eq(teamMembers.eventId, eventId),
        sql`lower(trim(${teamMembers.email})) = ${normalizedEmail}`
      )
    )
    .limit(1);

  if (memberRows[0]) {
    return {
      participantName: memberRows[0].memberName.trim(),
      participantEmail: normalizedEmail,
      teamId: memberRows[0].teamId,
      teamName: memberRows[0].teamName,
      college: memberRows[0].college.trim(),
      track: memberRows[0].track,
    };
  }

  // Fallback lookup: leaderEmail on teams table
  const leaderRows = await db
    .select({
      id: teams.id,
      teamId: teams.teamId,
      teamName: teams.teamName,
      track: teams.track,
    })
    .from(teams)
    .where(
      and(
        eq(teams.eventId, eventId),
        sql`lower(trim(${teams.leaderEmail})) = ${normalizedEmail}`
      )
    )
    .limit(1);

  if (leaderRows[0]) {
    const firstMember = await db
      .select({ name: teamMembers.name, college: teamMembers.college })
      .from(teamMembers)
      .where(eq(teamMembers.teamRecordId, leaderRows[0].id))
      .limit(1);

    return {
      participantName: firstMember[0]?.name?.trim() || 'Participant',
      participantEmail: normalizedEmail,
      teamId: leaderRows[0].teamId,
      teamName: leaderRows[0].teamName,
      college: firstMember[0]?.college?.trim() || '',
      track: leaderRows[0].track,
    };
  }

  return null;
}

export async function GET(request: NextRequest) {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({
        eventName: 'HackX 2026',
        availability: 'closed',
        config: normalizeReviewConfig(null),
        stats: { participantCount: 0, overall: 0, organization: 0, mentorship: 0, venue: 0 },
        reviews: [],
        viewer: { signedIn: false, emailVerified: false, isParticipant: false, alreadySubmitted: false },
      });
    }

    const config = normalizeReviewConfig(activeEvent.content?.reviewConfig);
    const availability = getReviewAvailability(activeEvent, Date.now());

    // Fetch all reviews for this event to compute accurate participant averages and public wall
    const allRows = await db
      .select()
      .from(eventReviews)
      .where(eq(eventReviews.eventId, activeEvent.id))
      .orderBy(desc(eventReviews.featured), desc(eventReviews.createdAt));

    const stats = computeReviewAverages(allRows);
    const publicCards = config.showPublicReviews
      ? allRows.filter((r) => canDisplayReviewPublicly(r)).map(toPublicReviewCard)
      : [];

    // Best-effort viewer status (does not fail GET if signed out)
    let viewer: {
      signedIn: boolean;
      emailVerified: boolean;
      isParticipant: boolean;
      alreadySubmitted: boolean;
      participantName?: string;
      teamId?: string;
      teamName?: string;
      college?: string;
      track?: string;
    } = {
      signedIn: false,
      emailVerified: false,
      isParticipant: false,
      alreadySubmitted: false,
    };

    try {
      const authHeader = request.headers.get('authorization');
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const student = await resolveVerifiedStudent(bearerToken);
      const emailLower = student.email.toLowerCase().trim();
      const matched = student.emailVerified
        ? await findRegisteredParticipant(activeEvent.id, emailLower)
        : null;
      const existing = student.emailVerified
        ? allRows.find((r) => r.participantEmail.toLowerCase().trim() === emailLower)
        : undefined;

      viewer = {
        signedIn: true,
        emailVerified: Boolean(student.emailVerified),
        isParticipant: Boolean(matched),
        alreadySubmitted: Boolean(existing),
        ...(matched
          ? {
              participantName: matched.participantName,
              teamId: matched.teamId,
              teamName: matched.teamName,
              college: matched.college,
              track: matched.track,
            }
          : {}),
      };
    } catch {
      // Signed out viewer
    }

    return NextResponse.json({
      eventName: activeEvent.name || 'HackX 2026',
      availability,
      config,
      stats,
      reviews: publicCards,
      viewer,
    });
  } catch (err) {
    console.error('GET /api/public/reviews error:', err);
    return NextResponse.json({ error: 'Failed to load reviews' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';
    const rl = await checkRateLimit(`review-submit:ip:${ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many review submissions. Please try again later.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const config = normalizeReviewConfig(activeEvent.content?.reviewConfig);
    const availability = getReviewAvailability(activeEvent, Date.now());
    if (availability !== 'open' || !config.allowSubmissions) {
      const msg =
        availability === 'waiting_for_end'
          ? 'Reviews will open once the hackathon has ended.'
          : 'Review submissions are currently closed.';
      return NextResponse.json({ error: msg }, { status: 403 });
    }

    // Require authenticated student with emailVerified === true
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: 'Please sign in with your registered Google account to submit a review.' },
        { status: 401 }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your email address must be verified before submitting a review.' },
        { status: 403 }
      );
    }

    const emailLower = student.email.toLowerCase().trim();
    const matched = await findRegisteredParticipant(activeEvent.id, emailLower);
    if (!matched) {
      return NextResponse.json(
        {
          error:
            'Only registered participants of this hackathon edition can submit a review. Make sure you are signed in with the email used on your team roster.',
        },
        { status: 403 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const parsed = participantReviewSubmitSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review input.' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    // Never auto-publish unless participant explicitly consented with allowPublic
    const initialPublished = Boolean(config.autoApprove && data.allowPublic);

    try {
      const [inserted] = await db
        .insert(eventReviews)
        .values({
          eventId: activeEvent.id,
          participantName: matched.participantName,
          participantEmail: matched.participantEmail,
          teamId: matched.teamId,
          teamName: matched.teamName,
          college: matched.college,
          track: matched.track,
          overallRating: data.overallRating,
          organizationRating: data.organizationRating,
          mentorshipRating: data.mentorshipRating,
          venueRating: data.venueRating,
          highlights: data.highlights,
          improvements: data.improvements,
          feedback: data.feedback,
          displayFeedback: null,
          allowPublic: data.allowPublic,
          published: initialPublished,
          featured: false,
          source: 'participant',
          editedAt: null,
        })
        .returning();

      scheduleActivityLogBackup(activeEvent, {
        category: 'reviews',
        action: 'participant_review_submitted',
        actor: matched.participantEmail,
        target: matched.teamId || matched.participantName,
        status: initialPublished ? 'published' : 'pending_moderation',
        details: `Overall ${data.overallRating}/5 (Org ${data.organizationRating}, Mentors ${data.mentorshipRating}, Venue ${data.venueRating}) | Public consent: ${data.allowPublic ? 'yes' : 'no'}`,
      });

      return NextResponse.json(
        {
          success: true,
          id: inserted.id,
          published: inserted.published,
          message: config.thankYouMessage,
        },
        { status: 201 }
      );
    } catch (insertErr) {
      const pgErr = unwrapPgError(insertErr);
      if (pgErr?.code === '23505') {
        return NextResponse.json(
          { error: 'You have already submitted a review for this hackathon edition.' },
          { status: 409 }
        );
      }
      throw insertErr;
    }
  } catch (err) {
    console.error('POST /api/public/reviews error:', err);
    return NextResponse.json({ error: 'Failed to submit review.' }, { status: 500 });
  }
}
