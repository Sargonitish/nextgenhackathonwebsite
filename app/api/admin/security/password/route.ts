import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, admins, loginLogs } from '@/db';
import {
  requireRole,
  hashPassword,
  comparePassword,
  signSession,
  getAuthErrorStatus,
} from '@/lib/auth';
import { verifyTotpCode } from '@/lib/totp';
import { changePasswordSchema } from '@/lib/validators';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');

    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid password update payload' },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword, code } = parsed.data;

    const rows = await db.select().from(admins).where(eq(admins.id, user.id)).limit(1);
    const admin = rows[0];
    if (!admin) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const isPasswordValid = await comparePassword(currentPassword, admin.passwordHash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'Current password is incorrect' },
        { status: 400 }
      );
    }

    const isTotpValid = verifyTotpCode(code, admin.totpSecret);
    if (!isTotpValid) {
      return NextResponse.json(
        { error: 'Invalid 2FA authenticator code' },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(newPassword);
    const updatedRows = await db
      .update(admins)
      .set({
        passwordHash: newHash,
        sessionVersion: sql`${admins.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(admins.id, admin.id))
      .returning();
    const updatedAdmin = updatedRows[0];

    const ip = getTrustedClientIp(request);
    const userAgent = request.headers.get('user-agent') || 'Unknown';
    await db
      .insert(loginLogs)
      .values({
        username: updatedAdmin.username,
        role: 'admin',
        ip,
        userAgent,
        success: true,
        reason: 'ADMIN_PASSWORD_CHANGED',
      })
      .catch((err) => console.error('Failed to log admin password change:', err));

    const sessionToken = await signSession(
      {
        sub: updatedAdmin.id,
        role: 'admin',
        name: updatedAdmin.username,
        ver: updatedAdmin.sessionVersion,
      },
      '8h'
    );

    const response = NextResponse.json({
      success: true,
      message: 'Admin master password updated successfully',
    });

    const isHttps = isSecureRequest(request);
    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60,
    });

    return response;
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin password update error:', error);
    return NextResponse.json(
      { error: 'Failed to update master password' },
      { status: 500 }
    );
  }
}
