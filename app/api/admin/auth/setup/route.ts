import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, count, eq, sql } from 'drizzle-orm';
import { db, admins, events } from '@/db';
import { generateTotpSecret, getTotpKeyUri, generateQrDataUrl, verifyTotpCode } from '@/lib/totp';
import { hashPassword, signSetupTotp, verifySetupTotp, signSession } from '@/lib/auth';
import { adminSetupSchema } from '@/lib/validators';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp, isSecureRequest } from '@/lib/requestIp';

export const dynamic = 'force-dynamic';

function isValidSetupKey(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    crypto.timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function GET(request: NextRequest) {
  try {
    const ip = getTrustedClientIp(request);
    const rateCheck = await checkRateLimit(`admin-setup:${ip}`, 10, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many setup attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const countRows = await db.select({ value: count() }).from(admins);
    if (Number(countRows[0]?.value ?? 0) > 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const requiredKey = process.env.ADMIN_SETUP_KEY;
    if (requiredKey) {
      const providedKey = request.headers.get('x-setup-key');
      if (!isValidSetupKey(providedKey, requiredKey)) {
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

    const isHttps = isSecureRequest(request);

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
    const ip = getTrustedClientIp(request);
    const rateCheck = await checkRateLimit(`admin-setup:${ip}`, 10, 15 * 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many setup attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const countRows = await db.select({ value: count() }).from(admins);
    if (Number(countRows[0]?.value ?? 0) > 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const requiredKey = process.env.ADMIN_SETUP_KEY;
    if (requiredKey) {
      const providedKey = request.headers.get('x-setup-key');
      if (!isValidSetupKey(providedKey, requiredKey)) {
        return NextResponse.json({ error: 'Invalid or missing ADMIN_SETUP_KEY' }, { status: 403 });
      }
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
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

    const newAdmin = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(739184621)`);
      const lockedCountRows = await tx.select({ value: count() }).from(admins);
      if (Number(lockedCountRows[0]?.value ?? 0) > 0) {
        return null;
      }
      const inserted = await tx
        .insert(admins)
        .values({
          username: username.toLowerCase().trim(),
          passwordHash,
          totpSecret: setupPayload.secret,
          totpEnabled: true,
          failedAttempts: 0,
        })
        .returning();
      return inserted[0] ?? null;
    });

    if (!newAdmin) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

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

    const isHttps = isSecureRequest(request);

    response.cookies.set('setup_totp', '', {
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
    console.error('Setup POST error:', error);
    return NextResponse.json({ error: 'Failed to complete admin setup' }, { status: 500 });
  }
}
