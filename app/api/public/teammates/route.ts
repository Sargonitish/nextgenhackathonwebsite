import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, teammatePosts } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { unwrapPgError } from '@/lib/dbHelpers';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { teammatePostSchema } from '@/lib/tier3';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({
        eventName: 'HackX 2026',
        open: false,
        tracks: [],
        posts: [],
        myPost: null,
      });
    }

    const isOpen = Boolean(activeEvent.settings?.registrationOpen);
    const rows = isOpen
      ? await db
          .select({
            id: teammatePosts.id,
            authorName: teammatePosts.authorName,
            authorEmail: teammatePosts.authorEmail,
            college: teammatePosts.college,
            roleType: teammatePosts.roleType,
            teamName: teammatePosts.teamName,
            preferredTrack: teammatePosts.preferredTrack,
            skills: teammatePosts.skills,
            bio: teammatePosts.bio,
            contactInfo: teammatePosts.contactInfo,
            createdAt: teammatePosts.createdAt,
          })
          .from(teammatePosts)
          .where(and(eq(teammatePosts.eventId, activeEvent.id), eq(teammatePosts.active, true)))
          .orderBy(desc(teammatePosts.updatedAt))
          .limit(100)
      : [];

    let myEmail: string | null = null;
    try {
      const authHeader = request.headers.get('authorization');
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const student = await resolveVerifiedStudent(bearerToken);
      if (student.emailVerified) {
        myEmail = student.email.toLowerCase().trim();
      }
    } catch {
      myEmail = null;
    }

    let myPostRow = null;
    if (myEmail && isOpen) {
      const [own] = await db
        .select({
          id: teammatePosts.id,
          authorName: teammatePosts.authorName,
          college: teammatePosts.college,
          roleType: teammatePosts.roleType,
          teamName: teammatePosts.teamName,
          preferredTrack: teammatePosts.preferredTrack,
          skills: teammatePosts.skills,
          bio: teammatePosts.bio,
          contactInfo: teammatePosts.contactInfo,
        })
        .from(teammatePosts)
        .where(
          and(
            eq(teammatePosts.eventId, activeEvent.id),
            eq(teammatePosts.authorEmail, myEmail),
            eq(teammatePosts.active, true)
          )
        )
        .limit(1);
      myPostRow = own || null;
    }

    return NextResponse.json({
      eventName: activeEvent.name,
      open: isOpen,
      tracks: (activeEvent.tracks || []).map((t) => t.title).filter(Boolean),
      posts: rows.map((r) => ({
        id: r.id,
        authorName: r.authorName,
        college: r.college,
        roleType: r.roleType,
        teamName: r.teamName,
        preferredTrack: r.preferredTrack,
        skills: r.skills,
        bio: r.bio,
        contactInfo: r.contactInfo,
        createdAt: r.createdAt,
        isMine: Boolean(myEmail && r.authorEmail.toLowerCase().trim() === myEmail),
      })),
      myPost: myPostRow
        ? {
            id: myPostRow.id,
            authorName: myPostRow.authorName,
            college: myPostRow.college,
            roleType: myPostRow.roleType,
            teamName: myPostRow.teamName,
            preferredTrack: myPostRow.preferredTrack,
            skills: myPostRow.skills,
            bio: myPostRow.bio,
            contactInfo: myPostRow.contactInfo,
          }
        : null,
    });
  } catch (err) {
    console.error('GET /api/public/teammates error:', err);
    return NextResponse.json({ error: 'Failed to load teammate board' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      '127.0.0.1';
    const rl = await checkRateLimit(`teammate-post:ip:${ip}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent || !activeEvent.settings?.registrationOpen) {
      return NextResponse.json(
        { error: 'Teammate Finder is only open while registration is active.' },
        { status: 403 }
      );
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
        { error: 'Sign in with Google to post on Teammate Finder.' },
        { status: 401 }
      );
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = teammatePostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid post fields.' },
        { status: 400 }
      );
    }

    const emailLower = student.email.toLowerCase().trim();
    const now = new Date();
    const [saved] = await db
      .insert(teammatePosts)
      .values({
        eventId: activeEvent.id,
        googleId: student.googleId,
        authorName: parsed.data.authorName,
        authorEmail: emailLower,
        college: parsed.data.college,
        roleType: parsed.data.roleType,
        teamName: parsed.data.teamName,
        preferredTrack: parsed.data.preferredTrack,
        skills: parsed.data.skills,
        bio: parsed.data.bio,
        contactInfo: parsed.data.contactInfo,
        active: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [teammatePosts.eventId, teammatePosts.authorEmail],
        set: {
          googleId: student.googleId,
          authorName: parsed.data.authorName,
          college: parsed.data.college,
          roleType: parsed.data.roleType,
          teamName: parsed.data.teamName,
          preferredTrack: parsed.data.preferredTrack,
          skills: parsed.data.skills,
          bio: parsed.data.bio,
          contactInfo: parsed.data.contactInfo,
          active: true,
          updatedAt: now,
        },
      })
      .returning();

    const wasCreated =
      saved && Math.abs(saved.createdAt.getTime() - saved.updatedAt.getTime()) < 1000;

    return NextResponse.json(
      {
        success: true,
        post: saved,
        message: wasCreated ? 'Card posted!' : 'Card updated!',
      },
      { status: wasCreated ? 201 : 200 }
    );
  } catch (err) {
    if (unwrapPgError(err)?.code === '23505') {
      return NextResponse.json(
        { error: 'A teammate card for your account already exists. Please retry.' },
        { status: 409 }
      );
    }
    console.error('POST /api/public/teammates error:', err);
    return NextResponse.json({ error: 'Failed to save teammate card' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let student;
    try {
      student = await resolveVerifiedStudent(bearerToken);
    } catch {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    if (!student.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    const emailLower = student.email.toLowerCase().trim();
    await db
      .delete(teammatePosts)
      .where(
        and(eq(teammatePosts.eventId, activeEvent.id), eq(teammatePosts.authorEmail, emailLower))
      );

    return NextResponse.json({ success: true, message: 'Your teammate card was removed.' });
  } catch (err) {
    console.error('DELETE /api/public/teammates error:', err);
    return NextResponse.json({ error: 'Failed to delete teammate card' }, { status: 500 });
  }
}
