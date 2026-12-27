import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, teams, waitlistEntries } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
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
      return NextResponse.json({ error: 'Your Google email must be verified.' }, { status: 403 });
    }

    const parsed = waitlistJoinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid waitlist details.' },
        { status: 400 }
      );
    }

    const cleanEmail = student.email.toLowerCase().trim();

    const [existingTeam] = await db
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.eventId, activeEvent.id), eq(teams.leaderEmail, cleanEmail)))
      .limit(1);

    if (existingTeam) {
      return NextResponse.json(
        { error: 'Your Google account already has a registered team for this event.' },
        { status: 409 }
      );
    }

    const [existingWaitlist] = await db
      .select({ id: waitlistEntries.id, status: waitlistEntries.status })
      .from(waitlistEntries)
      .where(
        and(eq(waitlistEntries.eventId, activeEvent.id), eq(waitlistEntries.leaderEmail, cleanEmail))
      )
      .limit(1);

    if (existingWaitlist) {
      return NextResponse.json(
        {
          error:
            existingWaitlist.status === 'invited'
              ? 'You already have an active waitlist invite! Check your email for the registration link.'
              : 'Your team is already on the priority waitlist.',
        },
        { status: 409 }
      );
    }

    const [inserted] = await db
      .insert(waitlistEntries)
      .values({
        eventId: activeEvent.id,
        teamName: parsed.data.teamName,
        track: parsed.data.track,
        leaderName: parsed.data.leaderName,
        leaderEmail: cleanEmail,
        leaderPhone: parsed.data.leaderPhone,
        college: parsed.data.college,
        memberCount: parsed.data.memberCount,
        googleId: student.googleId,
        status: 'waiting',
      })
      .returning();

    return NextResponse.json(
      {
        success: true,
        entry: inserted,
        message: 'Added to the Priority Waitlist! We will email you if a slot opens up.',
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/public/waitlist error:', err);
    return NextResponse.json({ error: 'Failed to join waitlist' }, { status: 500 });
  }
}
