import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, admins, loginLogs } from '@/db';
import { verifyPreAuth, signSession } from '@/lib/auth';
import { verifyTotpCode } from '@/lib/totp';
import { verifyTotpSchema } from '@/lib/validators';
import { scheduleActivityLogBackup } from '@/lib/googleFormBackup';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const userAgent = request.headers.get('user-agent') || 'Unknown';
    const isHttps = isSecureRequest(request);

    const ipRateCheck = await checkRateLimit(`totp:ip:${ip}`, 10, 5 * 60 * 1000);
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const preAuthCookie = request.cookies.get('pre_auth')?.value;
    if (!preAuthCookie) {
      return NextResponse.json(
        { error: '2FA session expired. Please enter your password again.' },
        { status: 401 }
      );
    }

    const preAuth = await verifyPreAuth(preAuthCookie);
    if (!preAuth || !preAuth.adminId) {
      return NextResponse.json(
        { error: 'Invalid or expired 2FA authorization token.' },
        { status: 401 }
      );
    }

    const adminRateCheck = await checkRateLimit(
      `totp:admin:${preAuth.adminId}`,
      10,
      5 * 60 * 1000
    );
    if (!adminRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const validation = verifyTotpSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Please provide a 6-digit code' },
        { status: 400 }
      );
    }

    const { code } = validation.data;

    const rows = await db.select().from(admins).where(eq(admins.id, preAuth.adminId)).limit(1);
    const admin = rows[0];
    if (!admin) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    if (admin.lockUntil && admin.lockUntil > new Date()) {
      const waitMinutes = Math.ceil((admin.lockUntil.getTime() - Date.now()) / (60 * 1000));
      return NextResponse.json(
        { error: `Account locked due to failed attempts. Try again in ${waitMinutes} minute(s).` },
        { status: 423 }
      );
    }

    const isValid = verifyTotpCode(code, admin.totpSecret);
    if (!isValid) {
      const lockUntilTime = new Date(Date.now() + 15 * 60 * 1000);
      await db
        .update(admins)
        .set({
          failedAttempts: sql`${admins.failedAttempts} + 1`,
          lockUntil: sql`CASE WHEN ${admins.failedAttempts} + 1 >= 5 THEN ${lockUntilTime} ELSE ${admins.lockUntil} END`,
          updatedAt: new Date(),
        })
        .where(eq(admins.id, admin.id));

      await db.insert(loginLogs).values({
        username: admin.username,
        role: 'admin',
        ip,
        userAgent,
        success: false,
        reason: 'Invalid TOTP code',
      });

      return NextResponse.json(
        { error: 'Invalid authentication code. Check your authenticator app.' },
        { status: 401 }
      );
    }

    const preAuthTokenHash = crypto.createHash('sha256').update(preAuthCookie).digest('hex');
    const replayCheck = await checkRateLimit(`pre-auth-used:${preAuthTokenHash}`, 1, 6 * 60 * 1000);
    if (!replayCheck.allowed) {
      const replayRes = NextResponse.json(
        { error: '2FA authorization token has already been used. Please log in again.' },
        { status: 401 }
      );
      replayRes.cookies.set('pre_auth', '', {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 0,
      });
      return replayRes;
    }

    const [updatedAdmin] = await db
      .update(admins)
      .set({ failedAttempts: 0, lockUntil: null, updatedAt: new Date() })
      .where(eq(admins.id, admin.id))
      .returning();

    const activeAdmin = updatedAdmin || admin;

    await db.insert(loginLogs).values({
      username: activeAdmin.username,
      role: 'admin',
      ip,
      userAgent,
      success: true,
      reason: 'TOTP verified successfully',
    });

    scheduleActivityLogBackup(null, {
      category: 'logins',
      action: 'admin_totp_verified',
      actor: activeAdmin.username,
      target: 'admin_panel',
      status: 'success',
      details: `Admin login verified from IP ${ip}`,
    });

    const sessionToken = await signSession(
      {
        sub: activeAdmin.id,
        role: 'admin',
        name: activeAdmin.username,
        ver: activeAdmin.sessionVersion ?? 1,
      },
      '8h'
    );

    const response = NextResponse.json({
      success: true,
      message: 'Authenticated successfully',
    });

    response.cookies.set('pre_auth', '', {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error('Verify TOTP Error:', error);
    return NextResponse.json({ error: 'An error occurred during verification' }, { status: 500 });
  }
}
