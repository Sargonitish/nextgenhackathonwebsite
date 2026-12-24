import { NextRequest, NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db, admins, events } from '@/db';
import { generateTotpSecret, getTotpKeyUri, generateQrDataUrl, verifyTotpCode } from '@/lib/totp';
import { hashPassword, signSetupTotp, verifySetupTotp, signSession } from '@/lib/auth';
import { adminSetupSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const countRows = await db.select({ value: count() }).from(admins);
    if (Number(countRows[0]?.value ?? 0) > 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const requiredKey = process.env.ADMIN_SETUP_KEY;
    if (requiredKey) {
      const providedKey =
        request.headers.get('x-setup-key') || new URL(request.url).searchParams.get('key');
      if (providedKey !== requiredKey) {
        return NextResponse.json({ error: 'Setup key required' }, { status: 403 });
      }
    }

    const activeRows = await db
      .select({ name: events.name })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);
    const eventName = activeRows[0]?.name || 'Hackathon';

    const secret = generateTotpSecret();
    const keyuri = getTotpKeyUri('admin', `${eventName} Admin`, secret);
    const qrDataUrl = await generateQrDataUrl(keyuri);

    const setupToken = await signSetupTotp(secret, 'admin');

    const response = NextResponse.json({
      setupDone: false,
      qrDataUrl,
      secretBase32: secret,
    });

    const isHttps = request.url.startsWith('https://');

    response.cookies.set('setup_totp', setupToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });

    return response;
  } catch (error) {
    console.error('Setup GET error:', error);
    return NextResponse.json({ error: 'Failed to inspect setup status' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const countRows = await db.select({ value: count() }).from(admins);
    if (Number(countRows[0]?.value ?? 0) > 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const body = await request.json();
    const requiredKey = process.env.ADMIN_SETUP_KEY;
    if (requiredKey) {
      const providedKey = request.headers.get('x-setup-key') || body.setupKey;
      if (providedKey !== requiredKey) {
        return NextResponse.json({ error: 'Invalid or missing ADMIN_SETUP_KEY' }, { status: 403 });
      }
    }

    const validation = adminSetupSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0]?.message || 'Invalid input data' },
        { status: 400 }
      );
    }

    const { username, password, code } = validation.data;

    const setupCookie = request.cookies.get('setup_totp')?.value;
    if (!setupCookie) {
      return NextResponse.json(
        { error: 'Setup session expired. Please refresh the page and try again.' },
        { status: 400 }
      );
    }

    const setupPayload = await verifySetupTotp(setupCookie);
    if (!setupPayload || !setupPayload.secret) {
      return NextResponse.json(
        { error: 'Invalid or expired setup token. Please refresh.' },
        { status: 400 }
      );
    }

    const isValid = verifyTotpCode(code, setupPayload.secret);
    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid 6-digit TOTP code. Ensure your authenticator device clock is synced.' },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);

    const inserted = await db
      .insert(admins)
      .values({
        username: username.toLowerCase().trim(),
        passwordHash,
        totpSecret: setupPayload.secret,
        totpEnabled: true,
        failedAttempts: 0,
      })
      .returning();
    const newAdmin = inserted[0];

    const sessionToken = await signSession(
      {
        sub: newAdmin.id,
        role: 'admin',
        name: newAdmin.username,
        ver: newAdmin.sessionVersion ?? 1,
      },
      '8h'
    );

    const response = NextResponse.json({
      success: true,
      message: 'Admin account created successfully.',
    });

    const isHttps = request.url.startsWith('https://');

    response.cookies.delete('setup_totp');
    response.cookies.set('session', sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error('Setup POST error:', error);
    return NextResponse.json({ error: 'Failed to complete admin setup' }, { status: 500 });
  }
}
