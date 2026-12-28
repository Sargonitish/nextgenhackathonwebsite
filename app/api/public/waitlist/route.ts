import { NextRequest, NextResponse } from 'next/server';
import { and, eq, or } from 'drizzle-orm';
import { db, teamMembers, teams, waitlistEntries } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { unwrapPgError } from '@/lib/dbHelpers';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { waitlistJoinSchema } from '@/lib/tier3';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      '127.0.0.1';
    const rl = await checkRateLimit(`waitlist-join:ip:${ip}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many waitlist requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    if (activeEvent.timer?.status === 'ended') {
      return NextResponse.json(
        { error: 'This hackathon edition has already concluded.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const bodyToken =
      body && typeof body === 'object' && typeof (body as any).googleToken === 'string'
        ? String((body as any).googleToken).trim()
        : '';

    let student;
    try {
      student = await resolveVerifiedStudent(bodyToken || bearerToken || null);
    } catch (err) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: 'Sign in with Google to join the priority waitlist.' },
        { status: 401 }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    const parsed = waitlistJoinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid waitlist details.' },
        { status: 400 }
      );
    }

    const minSize = activeEvent.settings?.minTeamSize ?? 2;
    const maxSize = activeEvent.settings?.maxTeamSize ?? 4;
    if (parsed.data.memberCount < minSize || parsed.data.memberCount > maxSize) {
      return NextResponse.json(
        { error: `Team size must be between ${minSize} and ${maxSize} members.` },
        { status: 400 }
      );
    }

    const configuredTracks = Array.isArray(activeEvent.tracks) ? activeEvent.tracks : [];
    const trimmedTrack = parsed.data.track.trim();
    const matchedTrack = configuredTracks.find(
      (t) => t.title.trim().toLowerCase() === trimmedTrack.toLowerCase()
    );
    if (configuredTracks.length > 0 && !matchedTrack) {
      return NextResponse.json(
        { error: 'Selected track is not valid for this edition.' },
        { status: 400 }
      );
    }
    const canonicalTrack = matchedTrack ? matchedTrack.title : trimmedTrack;

    const cleanEmail = student.email.toLowerCase().trim();

    const [[existingTeam], [existingMember]] = await Promise.all([
      db
        .select({ id: teams.id })
        .from(teams)
        .where(
          and(
            eq(teams.eventId, activeEvent.id),
            or(eq(teams.leaderGoogleId, student.googleId), eq(teams.leaderEmail, cleanEmail))
          )
        )
        .limit(1),
      db
        .select({ id: teamMembers.id })
        .from(teamMembers)
        .where(and(eq(teamMembers.eventId, activeEvent.id), eq(teamMembers.email, cleanEmail)))
        .limit(1),
    ]);

    if (existingTeam || existingMember) {
      return NextResponse.json(
        { error: 'Your Google account is already registered in a team for this event.' },
        { status: 409 }
      );
    }

    const [inserted] = await db
      .insert(waitlistEntries)
      .values({
        eventId: activeEvent.id,
        teamName: parsed.data.teamName,
        track: canonicalTrack,
        leaderName: parsed.data.leaderName,
        leaderEmail: cleanEmail,
        leaderPhone: parsed.data.leaderPhone,
        college: parsed.data.college,
        memberCount: parsed.data.memberCount,
        googleId: student.googleId,
        status: 'waiting',
      })
      .onConflictDoNothing({
        target: [waitlistEntries.eventId, waitlistEntries.leaderEmail],
      })
      .returning();

    if (!inserted) {
      const [existingWaitlist] = await db
        .select({ id: waitlistEntries.id, status: waitlistEntries.status })
        .from(waitlistEntries)
        .where(
          and(eq(waitlistEntries.eventId, activeEvent.id), eq(waitlistEntries.leaderEmail, cleanEmail))
        )
        .limit(1);

      return NextResponse.json(
        {
          error:
            existingWaitlist?.status === 'invited'
              ? 'You already have an active waitlist invite! Check your email for the registration link.'
              : 'Your team is already on the priority waitlist.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        entry: inserted,
        message: 'Added to the Priority Waitlist! We will email you if a slot opens up.',
      },
      { status: 201 }
    );
  } catch (err) {
    if (unwrapPgError(err)?.code === '23505') {
      return NextResponse.json(
        { error: 'Your team is already on the priority waitlist.' },
        { status: 409 }
      );
    }
    console.error('POST /api/public/waitlist error:', err);
    return NextResponse.json({ error: 'Failed to join waitlist' }, { status: 500 });
  }
}
