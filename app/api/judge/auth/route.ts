import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, judges } from '@/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { hashJudgeToken, signJudgeSession } from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      '127.0.0.1';
    const rl = await checkRateLimit(`judge-auth:ip:${ip}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many authentication attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!rawToken || rawToken.length < 16) {
      return NextResponse.json({ error: 'Valid judge access token is required.' }, { status: 400 });
    }

    const tokenHash = hashJudgeToken(rawToken);
    const [judge] = await db
      .select()
      .from(judges)
      .where(eq(judges.tokenHash, tokenHash))
      .limit(1);

    if (!judge) {
      return NextResponse.json({ error: 'Invalid or expired judge invite link.' }, { status: 401 });
    }

    if (!judge.active) {
      return NextResponse.json(
        { error: 'This judge access link has been revoked by the organizing team.' },
        { status: 403 }
      );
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

    const response = NextResponse.json({
      success: true,
      judge: {
        id: judge.id,
        name: judge.name,
        organization: judge.organization,
        assignedTracks: judge.assignedTracks,
      },
    });

    const isHttps = request.url.startsWith('https://');
    response.cookies.set('judge_session', sessionJwt, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60,
    });

    return response;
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
