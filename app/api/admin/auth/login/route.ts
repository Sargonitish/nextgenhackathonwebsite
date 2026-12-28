import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, admins, loginLogs } from '@/db';
import { verifyPassword, signPreAuth } from '@/lib/auth';
import { adminLoginSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const userAgent = request.headers.get('user-agent') || 'Unknown';

    const rateCheck = await checkRateLimit(`login:ip:${ip}`, 10, 5 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a few minutes before trying again.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validation = adminLoginSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const { username, password } = validation.data;
    const cleanUser = username.toLowerCase().trim();

    const rows = await db.select().from(admins).where(eq(admins.username, cleanUser)).limit(1);
    const admin = rows[0];

    if (!admin) {
      await verifyPassword(password, '$2a$12$e8Yk1m3d8sK6V5lZ9m1K1.1111111111111111111111111111111');
      await db.insert(loginLogs).values({
        username: cleanUser,
        role: 'admin',
        ip,
        userAgent,
        success: false,
        reason: 'User not found',
      });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (admin.lockUntil && admin.lockUntil > new Date()) {
      const waitMinutes = Math.ceil((admin.lockUntil.getTime() - Date.now()) / (60 * 1000));
      return NextResponse.json(
        { error: `Account locked due to multiple failed attempts. Try again in ${waitMinutes} minute(s).` },
        { status: 423 }
      );
    }

    const isPasswordValid = await verifyPassword(password, admin.passwordHash);
    if (!isPasswordValid) {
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
        reason: 'Incorrect password',
      });

      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const preAuthToken = await signPreAuth(admin.id);

    const response = NextResponse.json({
      success: true,
      next: 'totp',
      message: 'Password accepted. Enter your 2FA code.',
    });

    const isHttps = isSecureRequest(request);

    response.cookies.set('pre_auth', preAuthToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 300,
    });

    return response;
  } catch (error) {
    console.error('Admin Login Error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred during login' }, { status: 500 });
  }
}
