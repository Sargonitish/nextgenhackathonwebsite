import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, admins } from '@/db';
import { requireRole, signSetupTotp, verifySetupTotp } from '@/lib/auth';
import { generateTotpSecret, getTotpKeyUri, generateQrDataUrl, verifyTotpCode } from '@/lib/totp';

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
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to initiate 2FA reset' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');

    const body = await request.json();
    const { code, setupToken } = body;

    if (!code || !setupToken) {
      return NextResponse.json(
        { error: 'Verification code and setup token are required' },
        { status: 400 }
      );
    }

    const payload = await verifySetupTotp(setupToken);
    if (!payload || !payload.secret) {
      return NextResponse.json(
        { error: 'Setup session expired. Please regenerate QR code.' },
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
        updatedAt: new Date(),
      })
      .where(eq(admins.id, user.id))
      .returning({ id: admins.id });

    if (!updated[0]) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: '2FA Authenticator reset successfully! Use your new app profile for future logins.',
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Failed to verify 2FA reset' }, { status: 500 });
  }
}
