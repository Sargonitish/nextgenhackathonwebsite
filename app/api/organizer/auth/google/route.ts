import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, loginLogs, organizers } from '@/db';
import { signSession } from '@/lib/auth';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { GoogleTokenError } from '@/lib/googleAuth';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1';
    const userAgent = request.headers.get('user-agent') || 'Unknown';

    const rateCheck = await checkRateLimit(`org-google-login:${ip}`, 30, 5 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait 5 minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const googleToken =
      typeof body?.googleToken === 'string' ? body.googleToken.trim() : null;

    let verifiedUser;
    try {
      verifiedUser = await resolveVerifiedStudent(googleToken);
    } catch (err: any) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: 'Google sign-in could not be verified. Please try again.' },
        { status: 401 }
      );
    }

    if (!verifiedUser.emailVerified || !verifiedUser.email) {
      return NextResponse.json(
        { error: 'Your Google account email must be verified to sign in.' },
        { status: 403 }
      );
    }

    const normalizedEmail = verifiedUser.email.toLowerCase().trim();

    const rows = await db
      .select()
      .from(organizers)
      .where(eq(organizers.email, normalizedEmail))
      .limit(1);
    const organizer = rows[0];

    if (!organizer) {
      await db.insert(loginLogs).values({
        username: normalizedEmail,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: 'Google sign-in: organizer email not found',
      });
      return NextResponse.json(
        {
          error:
            'No organizer account found for this Google email. Apply for organizer access first.',
        },
        { status: 403 }
      );
    }

    if (organizer.lockUntil && organizer.lockUntil > new Date()) {
      const waitMins = Math.ceil((organizer.lockUntil.getTime() - Date.now()) / (60 * 1000));
      return NextResponse.json(
        {
          error: `Account locked due to failed attempts. Try again in ${waitMins} minute(s).`,
        },
        { status: 423 }
      );
    }

    if (organizer.status === 'pending') {
      await db.insert(loginLogs).values({
        username: organizer.username,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: 'Google sign-in blocked: pending Super Admin approval',
      });
      return NextResponse.json(
        { error: 'Your organizer request is waiting for Super Admin approval.' },
        { status: 403 }
      );
    }

    if (organizer.status === 'rejected') {
      await db.insert(loginLogs).values({
        username: organizer.username,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: 'Google sign-in blocked: application rejected',
      });
      return NextResponse.json(
        {
          error: `Your organizer request was rejected: ${
            organizer.rejectReason || 'Does not match event requirements.'
          }`,
        },
        { status: 403 }
      );
    }

    if (organizer.status === 'suspended' || organizer.status !== 'approved') {
      await db.insert(loginLogs).values({
        username: organizer.username,
        role: 'organizer',
        ip,
        userAgent,
        success: false,
        reason: `Google sign-in blocked: status is ${organizer.status}`,
      });
      return NextResponse.json(
        {
          error:
            'Your organizer access has been suspended or revoked. Please contact the administrator.',
        },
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
      reason: 'Organizer authenticated via Google',
    });

    scheduleActivityLogBackup(null, {
      category: 'logins',
      action: 'organizer_google_login',
      actor: organizer.username,
      target: 'organizer_portal',
      status: 'success',
      details: `Organizer ${organizer.name} signed in via Google from IP ${ip}`,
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

    const isHttps = request.url.startsWith('https://');
    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 12 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error('Organizer Google login error:', error);
    return NextResponse.json({ error: 'Google authentication failed' }, { status: 500 });
  }
}
