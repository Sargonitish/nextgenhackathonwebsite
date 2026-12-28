import { NextRequest, NextResponse } from 'next/server';
import { eq, or, sql } from 'drizzle-orm';
import { db, loginLogs, organizers } from '@/db';
import { verifyPassword, signSession } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const userAgent = request.headers.get('user-agent') || 'Unknown';

    const rateCheck = await checkRateLimit(`org-login:${ip}`, 30, 5 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait 5 minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Please enter your username/email and password' },
        { status: 400 }
      );
    }
    const { usernameOrEmail, password } = body as Record<string, unknown>;

    if (
      typeof usernameOrEmail !== 'string' ||
      !usernameOrEmail.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      return NextResponse.json(
        { error: 'Please enter your username/email and password' },
        { status: 400 }
      );
    }

    const cleanIdent = usernameOrEmail.toLowerCase().trim();

    const rows = await db
      .select()
      .from(organizers)
      .where(or(eq(organizers.username, cleanIdent), eq(organizers.email, cleanIdent)))
      .limit(1);
    const organizer = rows[0];

    if (!organizer) {
      await verifyPassword(password, '$2a$12$e8Yk1m3d8sK6V5lZ9m1K1.1111111111111111111111111111111');
      await db.insert(loginLogs).values({
        username: cleanIdent,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: 'User not found',
      });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (organizer.lockUntil && organizer.lockUntil > new Date()) {
      const waitMins = Math.ceil((organizer.lockUntil.getTime() - Date.now()) / (60 * 1000));
      return NextResponse.json(
        { error: `Account locked due to failed attempts. Try again in ${waitMins} minute(s).` },
        { status: 423 }
      );
    }

    const isMatch = await verifyPassword(password, organizer.passwordHash);
    if (!isMatch) {
      const lockUntilTime = new Date(Date.now() + 15 * 60 * 1000);
      await db
        .update(organizers)
        .set({
          failedAttempts: sql`${organizers.failedAttempts} + 1`,
          lockUntil: sql`CASE WHEN ${organizers.failedAttempts} + 1 >= 5 THEN ${lockUntilTime} ELSE ${organizers.lockUntil} END`,
          updatedAt: new Date(),
        })
        .where(eq(organizers.id, organizer.id));

      await db.insert(loginLogs).values({
        username: organizer.username,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: 'Incorrect password',
      });

      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (organizer.status === 'pending') {
      return NextResponse.json(
        { error: 'Your request is waiting for admin approval.' },
        { status: 403 }
      );
    }

    if (organizer.status === 'rejected') {
      return NextResponse.json(
        {
          error: `Your request was rejected: ${
            organizer.rejectReason || 'Does not match event requirements.'
          }`,
        },
        { status: 403 }
      );
    }

    if (organizer.status === 'suspended') {
      return NextResponse.json(
        { error: 'Your access has been revoked. Please contact the administrator.' },
        { status: 403 }
      );
    }

    await db
      .update(organizers)
      .set({
        failedAttempts: 0,
        lockUntil: null,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(organizers.id, organizer.id));

    await db.insert(loginLogs).values({
      username: organizer.username,
      role: 'organizer',
      ip,
      userAgent,
      success: true,
      reason: 'Organizer authenticated successfully',
    });

    scheduleActivityLogBackup(null, {
      category: 'logins',
      action: 'organizer_password_login',
      actor: organizer.username,
      target: 'organizer_portal',
      status: 'success',
      details: `Organizer ${organizer.name} signed in via password from IP ${ip}`,
    });

    const sessionToken = await signSession(
      {
        sub: organizer.id,
        role: 'organizer',
        name: organizer.name,
        ver: organizer.sessionVersion || 0,
      },
      '12h'
    );

    const response = NextResponse.json({
      success: true,
      message: 'Welcome back! Redirecting to Organizer Portal...',
    });

    const isHttps = isSecureRequest(request);

    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 12 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error('Organizer login error:', error);
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}
