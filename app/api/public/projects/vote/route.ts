import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or, sql } from 'drizzle-orm';
import { db, projectSubmissions, projectVotes, teamMembers, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { normalizeSubmissionConfig } from '@/lib/submissions';

export const dynamic = 'force-dynamic';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
}

function extractClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

export async function GET(request: NextRequest) {
  try {
    let student = null;
    try {
      student = await resolveVerifiedStudent(extractBearerToken(request));
    } catch {
      student = null;
    }

    if (!student || !student.emailVerified) {
      return NextResponse.json(
        { authenticated: false, votedSubmissionId: null },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json(
        { authenticated: true, votedSubmissionId: null },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const voterEmail = student.email.trim().toLowerCase();
    const [existingVote] = await db
      .select({ submissionId: projectVotes.submissionId })
      .from(projectVotes)
      .where(
        and(
          eq(projectVotes.eventId, activeEvent.id),
          eq(projectVotes.voterEmail, voterEmail)
        )
      )
      .limit(1);

    return NextResponse.json(
      {
        authenticated: true,
        votedSubmissionId: existingVote?.submissionId ?? null,
      },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('GET /api/public/projects/vote error:', err);
    return NextResponse.json(
      { error: 'Failed to load vote status' },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = extractClientIp(request);
    const ipRl = await checkRateLimit(`project-vote:ip:${ip}`, 30, 5 * 60 * 1000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: 'Too many voting requests. Please wait a few minutes.' },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    let student;
    try {
      student = await resolveVerifiedStudent(extractBearerToken(request));
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json(
          { error: err.message },
          { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { error: 'Please sign in with Google to vote.' },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email must be verified to vote.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const voterEmail = student.email.trim().toLowerCase();
    const emailRl = await checkRateLimit(`project-vote:email:${voterEmail}`, 20, 5 * 60 * 1000);
    if (!emailRl.allowed) {
      return NextResponse.json(
        { error: 'You are voting too quickly. Please wait a moment and try again.' },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json(
        { error: 'No active hackathon edition found.' },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const config = normalizeSubmissionConfig(activeEvent.settings?.submissionConfig);
    if (!config.publishGallery) {
      return NextResponse.json(
        { error: 'The public project showcase gallery is not open yet.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
    if (!config.votingOpen) {
      return NextResponse.json(
        { error: 'People\'s Choice voting is currently closed.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const submissionId =
      rawBody && typeof rawBody === 'object' && typeof rawBody.submissionId === 'string'
        ? rawBody.submissionId.trim()
        : '';

    if (!submissionId) {
      return NextResponse.json(
        { error: 'A valid project submissionId is required.' },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const [submission] = await db
      .select({
        id: projectSubmissions.id,
        teamRecordId: projectSubmissions.teamRecordId,
      })
      .from(projectSubmissions)
      .where(
        and(
          eq(projectSubmissions.id, submissionId),
          eq(projectSubmissions.eventId, activeEvent.id),
          eq(projectSubmissions.isFinal, true)
        )
      )
      .limit(1);

    if (!submission) {
      return NextResponse.json(
        { error: 'Finalized project submission not found.' },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    // Block self-team voting (both teamMembers and team leader record)
    const [ownMembership, ownLeaderTeam] = await Promise.all([
      db
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(
          and(
            eq(teamMembers.eventId, activeEvent.id),
            eq(teamMembers.teamRecordId, submission.teamRecordId),
            eq(teamMembers.email, voterEmail)
          )
        )
        .limit(1),
      db
        .select({ id: teams.id })
        .from(teams)
        .where(
          and(
            eq(teams.id, submission.teamRecordId),
            eq(teams.eventId, activeEvent.id),
            or(eq(teams.leaderEmail, voterEmail), eq(teams.leaderGoogleId, student.googleId))
          )
        )
        .limit(1),
    ]);

    if (ownMembership[0] || ownLeaderTeam[0]) {
      return NextResponse.json(
        { error: 'You cannot vote for your own team\'s project.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    await db
      .insert(projectVotes)
      .values({
        eventId: activeEvent.id,
        submissionId: submission.id,
        teamRecordId: submission.teamRecordId,
        voterEmail,
      })
      .onConflictDoUpdate({
        target: [projectVotes.eventId, projectVotes.voterEmail],
        set: {
          submissionId: submission.id,
          teamRecordId: submission.teamRecordId,
          createdAt: new Date(),
        },
      });

    const [countRow] = await db
      .select({ voteCount: sql<number>`count(*)::int` })
      .from(projectVotes)
      .where(
        and(
          eq(projectVotes.eventId, activeEvent.id),
          eq(projectVotes.submissionId, submission.id)
        )
      );

    return NextResponse.json(
      {
        success: true,
        votedSubmissionId: submission.id,
        voteCount: Number(countRow?.voteCount) || 0,
      },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('POST /api/public/projects/vote error:', err);
    return NextResponse.json(
      { error: 'Failed to submit vote' },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ip = extractClientIp(request);
    const ipRl = await checkRateLimit(`project-vote:ip:${ip}`, 30, 5 * 60 * 1000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: 'Too many voting requests. Please wait a few minutes.' },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    let student;
    try {
      student = await resolveVerifiedStudent(extractBearerToken(request));
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json(
          { error: err.message },
          { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { error: 'Please sign in with Google to manage your vote.' },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email must be verified.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json(
        { error: 'No active hackathon edition found.' },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const config = normalizeSubmissionConfig(activeEvent.settings?.submissionConfig);
    if (!config.publishGallery || !config.votingOpen) {
      return NextResponse.json(
        { error: 'People\'s Choice voting is currently closed.' },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const voterEmail = student.email.trim().toLowerCase();
    const deleted = await db
      .delete(projectVotes)
      .where(
        and(
          eq(projectVotes.eventId, activeEvent.id),
          eq(projectVotes.voterEmail, voterEmail)
        )
      )
      .returning({ submissionId: projectVotes.submissionId });

    const removedSubmissionId = deleted[0]?.submissionId ?? null;
    let voteCount = 0;
    if (removedSubmissionId) {
      const [countRow] = await db
        .select({ voteCount: sql<number>`count(*)::int` })
        .from(projectVotes)
        .where(
          and(
            eq(projectVotes.eventId, activeEvent.id),
            eq(projectVotes.submissionId, removedSubmissionId)
          )
        );
      voteCount = Number(countRow?.voteCount) || 0;
    }

    return NextResponse.json(
      {
        success: true,
        votedSubmissionId: null,
        removedSubmissionId,
        voteCount,
      },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('DELETE /api/public/projects/vote error:', err);
    return NextResponse.json(
      { error: 'Failed to remove vote' },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
