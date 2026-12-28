import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db, judges } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { verifyPassword } from '@/lib/auth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { hashJudgeToken, judgeLoginSchema, signJudgeSession } from '@/lib/judging';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

function buildSuccessSessionResponse(
  request: NextRequest,
  judge: typeof judges.$inferSelect,
  sessionJwt: string
) {
  const response = NextResponse.json({
    success: true,
    judge: {
      id: judge.id,
      name: judge.name,
      email: judge.email,
      organization: judge.organization,
      assignedTracks: judge.assignedTracks,
    },
  });

  const isHttps = isSecureRequest(request);
  response.cookies.set('judge_session', sessionJwt, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60,
  });
  return response;
}

function checkJudgeEligibility(judge: typeof judges.$inferSelect | undefined): {
  ok: boolean;
  status: number;
  error: string;
} {
  if (!judge) {
    return { ok: false, status: 401, error: 'Invalid credentials or judge account not found.' };
  }
  if (judge.lockUntil && judge.lockUntil > new Date()) {
    const mins = Math.ceil((judge.lockUntil.getTime() - Date.now()) / (60 * 1000));
    return {
      ok: false,
      status: 423,
      error: `Account temporarily locked due to failed attempts. Try again in ${mins} minute(s).`,
    };
  }
  if (judge.status === 'pending') {
    return {
      ok: false,
      status: 403,
      error: 'Your judge account is awaiting Super Admin approval.',
    };
  }
  if (judge.status === 'rejected' || judge.status === 'suspended' || !judge.active) {
    return {
      ok: false,
      status: 403,
      error: 'Your judge access has been suspended or revoked by the organizing team.',
    };
  }
  return { ok: true, status: 200, error: '' };
}

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const rl = await checkRateLimit(`judge-auth:ip:${ip}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many authentication attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    // Mode 1: Password login (email + password)
    if (body.mode === 'password') {
      const parsed = judgeLoginSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Email and password are required.' },
          { status: 400 }
        );
      }

      const activeEvent = await getActiveEvent({ bypassCache: true });
      if (!activeEvent) {
        return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
      }

      const cleanEmail = parsed.data.email.toLowerCase().trim();
      const [judge] = await db
        .select()
        .from(judges)
        .where(and(eq(judges.eventId, activeEvent.id), eq(judges.email, cleanEmail)))
        .limit(1);

      if (!judge || !judge.passwordHash) {
        await verifyPassword(
          parsed.data.password,
          '$2a$12$e8Yk1m3d8sK6V5lZ9m1K1.1111111111111111111111111111111'
        );
        return NextResponse.json(
          { error: 'Invalid email or password.' },
          { status: 401 }
        );
      }

      if (judge.lockUntil && judge.lockUntil > new Date()) {
        const mins = Math.ceil((judge.lockUntil.getTime() - Date.now()) / (60 * 1000));
        return NextResponse.json(
          { error: `Account locked due to failed attempts. Try again in ${mins} minute(s).` },
          { status: 423 }
        );
      }

      const match = await verifyPassword(parsed.data.password, judge.passwordHash);
      if (!match) {
        const lockUntilTime = new Date(Date.now() + 15 * 60 * 1000);
        await db
          .update(judges)
          .set({
            failedAttempts: sql`${judges.failedAttempts} + 1`,
            lockUntil: sql`CASE WHEN ${judges.failedAttempts} + 1 >= 5 THEN ${lockUntilTime} ELSE ${judges.lockUntil} END`,
            updatedAt: new Date(),
          })
          .where(eq(judges.id, judge.id));
        return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
      }

      const check = checkJudgeEligibility(judge);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }

      await db
        .update(judges)
        .set({ failedAttempts: 0, lockUntil: null, lastSeenAt: new Date(), updatedAt: new Date() })
        .where(eq(judges.id, judge.id));

      const sessionJwt = await signJudgeSession({
        sub: judge.id,
        role: 'judge',
        eventId: judge.eventId,
        name: judge.name,
      });
      return buildSuccessSessionResponse(request, judge, sessionJwt);
    }

    // Mode 2: Google Sign-In (email matched against approved judge)
    if (body.mode === 'google') {
      const googleToken =
        typeof body.googleToken === 'string' ? body.googleToken.trim() : null;

      let verifiedUser;
      try {
        verifiedUser = await resolveVerifiedStudent(googleToken);
      } catch (err: unknown) {
        if (err instanceof GoogleTokenError) {
          return NextResponse.json({ error: err.message }, { status: err.status });
        }
        return NextResponse.json(
          { error: 'Google sign-in could not be verified.' },
          { status: 401 }
        );
      }

      if (!verifiedUser.emailVerified || !verifiedUser.email) {
        return NextResponse.json(
          { error: 'Your Google email must be verified to sign in.' },
          { status: 403 }
        );
      }

      const activeEvent = await getActiveEvent({ bypassCache: true });
      if (!activeEvent) {
        return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
      }

      const cleanEmail = verifiedUser.email.toLowerCase().trim();
      const [judge] = await db
        .select()
        .from(judges)
        .where(and(eq(judges.eventId, activeEvent.id), eq(judges.email, cleanEmail)))
        .limit(1);

      if (!judge) {
        return NextResponse.json(
          { error: 'No judge account found for this Google email. Apply at /judge/signup first.' },
          { status: 403 }
        );
      }

      const check = checkJudgeEligibility(judge);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }

      await db
        .update(judges)
        .set({ lastSeenAt: new Date(), updatedAt: new Date() })
        .where(eq(judges.id, judge.id));

      const sessionJwt = await signJudgeSession({
        sub: judge.id,
        role: 'judge',
        eventId: judge.eventId,
        name: judge.name,
      });
      return buildSuccessSessionResponse(request, judge, sessionJwt);
    }

    // Mode 3: Magic invite link token
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    if (!rawToken || rawToken.length < 16) {
      return NextResponse.json({ error: 'Valid judge access token is required.' }, { status: 400 });
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const tokenHash = hashJudgeToken(rawToken);
    const [judge] = await db
      .select()
      .from(judges)
      .where(and(eq(judges.eventId, activeEvent.id), eq(judges.tokenHash, tokenHash)))
      .limit(1);

    if (!judge) {
      return NextResponse.json({ error: 'Invalid or expired judge invite link.' }, { status: 401 });
    }

    const check = checkJudgeEligibility(judge);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    await db
      .update(judges)
      .set({ lastSeenAt: new Date(), updatedAt: new Date() })
      .where(eq(judges.id, judge.id));

    const sessionJwt = await signJudgeSession({
      sub: judge.id,
      role: 'judge',
      eventId: judge.eventId,
      name: judge.name,
    });
    return buildSuccessSessionResponse(request, judge, sessionJwt);
  } catch (err) {
    console.error('POST /api/judge/auth error:', err);
    return NextResponse.json({ error: 'Judge authentication failed' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete('judge_session');
  return response;
}
