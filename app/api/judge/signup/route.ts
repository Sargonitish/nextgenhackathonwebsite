import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, judges } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { hashPassword } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { judgeSignupSchema, normalizeJudgingConfig } from '@/lib/judging';
import { unwrapPgError } from '@/lib/dbHelpers';
import { getTrustedClientIp } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const rl = await checkRateLimit(`judge-signup:ip:${ip}`, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many signup attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active hackathon edition found.' }, { status: 404 });
    }

    const config = normalizeJudgingConfig(activeEvent.settings?.judgingConfig);
    if (config.signupOpen === false) {
      return NextResponse.json(
        { error: 'Judge self-registration is currently closed for this edition.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const parsed = judgeSignupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid judge registration details.' },
        { status: 400 }
      );
    }

    const cleanEmail = parsed.data.email.toLowerCase().trim();
    const [existing] = await db
      .select({ id: judges.id, status: judges.status })
      .from(judges)
      .where(and(eq(judges.eventId, activeEvent.id), eq(judges.email, cleanEmail)))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        {
          error:
            existing.status === 'pending'
              ? 'A judge application with this email is already pending admin approval.'
              : 'A judge account with this email already exists. Please sign in at /judge/login.',
        },
        { status: 409 }
      );
    }

    const configuredCode = config.signupCode?.trim();
    const providedCode = parsed.data.signupCode.trim();
    const isCodeMatched = Boolean(configuredCode && providedCode && configuredCode === providedCode);

    const passwordHash = await hashPassword(parsed.data.password);

    const [created] = await db
      .insert(judges)
      .values({
        eventId: activeEvent.id,
        name: parsed.data.name,
        email: cleanEmail,
        organization: parsed.data.organization,
        assignedTracks: [],
        tokenHash: null,
        passwordHash,
        status: isCodeMatched ? 'approved' : 'pending',
        active: true,
      })
      .returning({
        id: judges.id,
        name: judges.name,
        email: judges.email,
        status: judges.status,
      });

    return NextResponse.json(
      {
        success: true,
        judge: created,
        autoApproved: isCodeMatched,
        message: isCodeMatched
          ? 'Judge account approved! You can now sign in.'
          : 'Judge application submitted! Waiting for Super Admin approval before you can sign in.',
      },
      { status: 201 }
    );
  } catch (err) {
    const pgErr = unwrapPgError(err);
    if (pgErr.code === '23505') {
      return NextResponse.json(
        { error: 'A judge account with this email already exists. Please sign in at /judge/login.' },
        { status: 409 }
      );
    }
    console.error('POST /api/judge/signup error:', err);
    return NextResponse.json({ error: 'Failed to register judge account' }, { status: 500 });
  }
}
