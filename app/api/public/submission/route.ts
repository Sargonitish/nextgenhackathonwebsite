import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or, sql } from 'drizzle-orm';
import { db, projectSubmissions, teamMembers, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { unwrapPgError } from '@/lib/dbHelpers';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  getSubmissionAvailability,
  normalizeSubmissionConfig,
  projectSubmissionInputSchema,
} from '@/lib/submissions';

export const dynamic = 'force-dynamic';

async function findStudentTeamForEvent(
  eventId: string,
  student: { googleId: string; email: string }
) {
  const emailLower = student.email.toLowerCase().trim();
  const [leaderTeam] = await db
    .select()
    .from(teams)
    .where(
      and(
        eq(teams.eventId, eventId),
        or(eq(teams.leaderGoogleId, student.googleId), eq(teams.leaderEmail, emailLower))
      )
    )
    .limit(1);

  if (leaderTeam) {
    return leaderTeam;
  }

  const [memberRow] = await db
    .select({ teamRecordId: teamMembers.teamRecordId })
    .from(teamMembers)
    .where(and(eq(teamMembers.eventId, eventId), eq(teamMembers.email, emailLower)))
    .limit(1);

  if (!memberRow) return null;

  const [memberTeam] = await db
    .select()
    .from(teams)
    .where(eq(teams.id, memberRow.teamRecordId))
    .limit(1);
  return memberTeam || null;
}

export async function GET(request: NextRequest) {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({
        eventName: 'HackX 2026',
        config: normalizeSubmissionConfig(null),
        availability: 'disabled',
        viewer: { signedIn: false, emailVerified: false, hasTeam: false },
        team: null,
        submission: null,
      });
    }

    const config = normalizeSubmissionConfig(activeEvent.settings?.submissionConfig);
    const availability = getSubmissionAvailability(config, Date.now());

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    let student = null;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch {
      student = null;
    }

    if (!student) {
      return NextResponse.json({
        eventName: activeEvent.name,
        config,
        availability,
        viewer: { signedIn: false, emailVerified: false, hasTeam: false },
        team: null,
        submission: null,
      });
    }

    const team = student.emailVerified
      ? await findStudentTeamForEvent(activeEvent.id, student)
      : null;

    let submission = null;
    if (team) {
      const [subRow] = await db
        .select()
        .from(projectSubmissions)
        .where(
          and(
            eq(projectSubmissions.eventId, activeEvent.id),
            eq(projectSubmissions.teamRecordId, team.id)
          )
        )
        .limit(1);
      submission = subRow || null;
    }

    return NextResponse.json({
      eventName: activeEvent.name,
      config,
      availability,
      viewer: {
        signedIn: true,
        emailVerified: Boolean(student.emailVerified),
        email: student.email,
        hasTeam: Boolean(team),
      },
      team: team
        ? {
            id: team.id,
            teamId: team.teamId,
            teamName: team.teamName,
            track: team.track,
            paymentStatus: team.paymentStatus,
            checkedIn: team.checkedIn,
          }
        : null,
      submission,
    });
  } catch (err) {
    console.error('GET /api/public/submission error:', err);
    return NextResponse.json({ error: 'Failed to load submission status' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';
    const rl = await checkRateLimit(`project-submit:ip:${ip}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many submission requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const config = normalizeSubmissionConfig(activeEvent.settings?.submissionConfig);
    const availability = getSubmissionAvailability(config, Date.now());
    if (availability !== 'open') {
      const msg =
        availability === 'not_open_yet'
          ? 'Project submissions have not opened yet.'
          : availability === 'deadline_passed'
            ? 'The project submission deadline has passed.'
            : 'Project submissions are currently closed.';
      return NextResponse.json({ error: msg }, { status: 403 });
    }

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
        { error: 'Please sign in with Google to submit your project.' },
        { status: 401 }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email must be verified.' },
        { status: 403 }
      );
    }

    const team = await findStudentTeamForEvent(activeEvent.id, student);
    if (!team) {
      return NextResponse.json(
        { error: 'Only registered team members of the active edition can submit a project.' },
        { status: 403 }
      );
    }

    if (team.paymentStatus !== 'free' && team.paymentStatus !== 'verified') {
      return NextResponse.json(
        { error: 'Your team payment must be verified before submitting a project.' },
        { status: 403 }
      );
    }

    if (config.requireCheckedIn && !team.checkedIn) {
      return NextResponse.json(
        { error: 'Your team must complete desk QR check-in before submitting a project.' },
        { status: 403 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const parsed = projectSubmissionInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid submission fields.' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.isFinal && !data.repoUrl && !data.demoUrl && !data.deckUrl) {
      return NextResponse.json(
        {
          error:
            'To finalize your submission, provide at least one link (GitHub Repo, Live Demo, or Pitch Deck).',
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const submittedByEmail = student.email.toLowerCase().trim();

    const [saved] = await db
      .insert(projectSubmissions)
      .values({
        eventId: activeEvent.id,
        teamRecordId: team.id,
        teamId: team.teamId,
        projectTitle: data.projectTitle,
        tagline: data.tagline,
        description: data.description,
        track: team.track,
        repoUrl: data.repoUrl,
        demoUrl: data.demoUrl,
        videoUrl: data.videoUrl,
        deckUrl: data.deckUrl,
        techStack: data.techStack,
        submittedByEmail,
        isFinal: data.isFinal,
        submittedAt: data.isFinal ? now : null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [projectSubmissions.eventId, projectSubmissions.teamRecordId],
        set: {
          projectTitle: data.projectTitle,
          tagline: data.tagline,
          description: data.description,
          track: team.track,
          repoUrl: data.repoUrl,
          demoUrl: data.demoUrl,
          videoUrl: data.videoUrl,
          deckUrl: data.deckUrl,
          techStack: data.techStack,
          submittedByEmail,
          isFinal: data.isFinal,
          submittedAt: data.isFinal
            ? sql`COALESCE(${projectSubmissions.submittedAt}, ${now.toISOString()}::timestamptz)`
            : projectSubmissions.submittedAt,
          updatedAt: now,
        },
        setWhere: config.allowEditsAfterFinal
          ? undefined
          : eq(projectSubmissions.isFinal, false),
      })
      .returning();

    if (!saved) {
      return NextResponse.json(
        {
          error:
            'Your project submission is already finalized and locked. Contact an organizer if you need it unlocked.',
        },
        { status: 403 }
      );
    }

    const wasCreated = Math.abs(saved.createdAt.getTime() - saved.updatedAt.getTime()) < 1000;

    return NextResponse.json(
      {
        success: true,
        submission: saved,
        message: data.isFinal ? 'Project finalized for judging.' : 'Draft saved.',
      },
      { status: wasCreated ? 201 : 200 }
    );
  } catch (err) {
    if (unwrapPgError(err)?.code === '23505') {
      return NextResponse.json(
        { error: 'A concurrent submission update occurred. Please retry.' },
        { status: 409 }
      );
    }
    console.error('POST /api/public/submission error:', err);
    return NextResponse.json({ error: 'Failed to save project submission.' }, { status: 500 });
  }
}
