import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, admins, loginLogs } from '@/db';
import {
  requireRole,
  comparePassword,
  signSetupTotp,
  verifySetupTotp,
  signSession,
  getAuthErrorStatus,
} from '@/lib/auth';
import { generateTotpSecret, getTotpKeyUri, generateQrDataUrl, verifyTotpCode } from '@/lib/totp';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireRole('admin');

    const secret = generateTotpSecret();
    const keyuri = getTotpKeyUri(user.name, 'HackX Platform', secret);
    const qrDataUrl = await generateQrDataUrl(keyuri);
    const setupToken = await signSetupTotp(secret, user.name);

    return NextResponse.json({
      secret,
      qrDataUrl,
      setupToken,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to initiate 2FA reset' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }
    const { code, setupToken, currentPassword } = body as Record<string, unknown>;

    if (typeof currentPassword !== 'string' || !currentPassword) {
      return NextResponse.json(
        { error: 'Current password is required to reset 2FA' },
        { status: 400 }
      );
    }

    if (typeof code !== 'string' || !code || typeof setupToken !== 'string' || !setupToken) {
      return NextResponse.json(
        { error: 'Verification code and setup token are required' },
        { status: 400 }
      );
    }

    const adminRows = await db.select().from(admins).where(eq(admins.id, user.id)).limit(1);
    const admin = adminRows[0];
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

    const payload = await verifySetupTotp(setupToken);
    if (!payload || !payload.secret || payload.username !== user.name) {
      return NextResponse.json(
        { error: 'Setup session expired or invalid. Please regenerate QR code.' },
        { status: 400 }
      );
    }

    const isValid = verifyTotpCode(code, payload.secret);
    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid 6-digit authenticator code. Check clock and re-enter.' },
        { status: 400 }
      );
    }

    const updated = await db
      .update(admins)
      .set({
        totpSecret: payload.secret,
        totpEnabled: true,
        sessionVersion: sql`${admins.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(admins.id, user.id))
      .returning();

    const updatedAdmin = updated[0];
    if (!updatedAdmin) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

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
        reason: 'ADMIN_2FA_RESET',
      })
      .catch((err) => console.error('Failed to log admin 2FA reset:', err));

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
      message: '2FA Authenticator reset successfully! Use your new app profile for future logins.',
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
    return NextResponse.json({ error: 'Failed to verify 2FA reset' }, { status: 500 });
  }
}
