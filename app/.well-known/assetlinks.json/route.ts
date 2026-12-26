import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Serves Android Digital Asset Links for Trusted Web Activity (TWA) verification.
 * Configure ANDROID_APP_PACKAGE_NAME and ANDROID_APP_SHA256_FINGERPRINT
 * (comma-separated for multiple keystores) in Vercel Environment Variables.
 */
export async function GET() {
  const packageName =
    process.env.ANDROID_APP_PACKAGE_NAME?.trim() || 'app.vercel.marvelzhack.twa';
  const rawFingerprints = process.env.ANDROID_APP_SHA256_FINGERPRINT?.trim() || '';
  const fingerprints = rawFingerprints
    .split(',')
    .map((fp) => fp.trim())
    .filter(Boolean);

  const payload =
    fingerprints.length > 0
      ? [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: packageName,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
