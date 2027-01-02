import { NextRequest, NextResponse } from 'next/server';
import { getActiveEvent } from '@/lib/activeEvent';
import { checkRateLimit } from '@/lib/rateLimit';
import { getTrustedClientIp } from '@/lib/requestIp';
import { GoogleTokenError } from '@/lib/googleAuth';
import { resolveVerifiedStudent } from '@/lib/betterAuth';
import { uploadAuthenticatedPaymentToCloudinary } from '@/lib/cloudinary';
import { buildPaymentPublicId } from '@/lib/payment';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 3 * 1024 * 1024; // 3 MB

function detectImageTypeByMagicBytes(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    let formData: FormData | null = null;
    try {
      formData = await request.formData();
    } catch {
      formData = null;
    }

    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const googleToken = String(formData?.get('googleToken') || '').trim();

    let verifiedUser;
    try {
      verifiedUser = await resolveVerifiedStudent(googleToken || bearerToken || null);
    } catch (err: any) {
      if (err instanceof GoogleTokenError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status }
        );
      }
      return NextResponse.json(
        { error: 'Invalid Google authentication token.' },
        { status: 401 }
      );
    }

    if (!verifiedUser.emailVerified) {
      return NextResponse.json(
        { error: 'Your Google account email is not verified.' },
        { status: 403 }
      );
    }

    if (!formData) {
      return NextResponse.json(
        { error: 'Invalid upload request. Expected multipart/form-data.' },
        { status: 400 }
      );
    }

    const file = formData.get('file') as File | null;

    const ip = getTrustedClientIp(request);
    const ipRateCheck = await checkRateLimit(`upload-payment:ip:${ip}`, 30, 10 * 60 * 1000);
    if (!ipRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many upload attempts. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const userRateCheck = await checkRateLimit(
      `upload-payment:google:${verifiedUser.googleId}`,
      12,
      10 * 60 * 1000
    );
    if (!userRateCheck.allowed) {
      return NextResponse.json(
        { error: 'Too many payment screenshot uploads for this account.' },
        { status: 429 }
      );
    }

    if (!file) {
      return NextResponse.json({ error: 'Payment screenshot file is required.' }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: 'Screenshot must be under 3 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedType = detectImageTypeByMagicBytes(buffer);
    if (!detectedType) {
      return NextResponse.json(
        { error: 'Invalid image file. Only JPG, PNG, or WebP screenshots are accepted.' },
        { status: 400 }
      );
    }

    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json({ error: 'No active event found.' }, { status: 404 });
    }

    if (!activeEvent.settings?.payment?.isPaid) {
      return NextResponse.json(
        { error: 'Payment uploads are not enabled for this free event.' },
        { status: 400 }
      );
    }

    const cleanSlug = (activeEvent.slug || 'common').replace(/[^a-zA-Z0-9_-]/g, '');
    const folder = `hackathon/${cleanSlug}/payments`;
    const publicId = buildPaymentPublicId(verifiedUser.googleId);

    const uploaded = await uploadAuthenticatedPaymentToCloudinary(buffer, folder, publicId);

    return NextResponse.json({
      success: true,
      publicId: uploaded.publicId,
    });
  } catch (error) {
    console.error('Upload payment screenshot error:', error);
    return NextResponse.json(
      { error: 'Failed to upload payment screenshot.' },
      { status: 500 }
    );
  }
}
