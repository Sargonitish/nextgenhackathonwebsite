import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, certificates } from '@/db';
import { normalizeEmail, verifyDownloadProof } from '@/lib/certificate';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

const downloadSchema = z.object({
  certId: z.string().min(1),
  email: z.string().email(),
  downloadProof: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = downloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid download payload' }, { status: 400 });
    }

    const certId = parsed.data.certId.trim().toUpperCase();
    const email = normalizeEmail(parsed.data.email);

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      '127.0.0.1';
    const rl = await checkRateLimit(`cert-download:${ip}:${certId}`, 5, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many download requests for this certificate. Please try again later.' },
        { status: 429 }
      );
    }

    if (!verifyDownloadProof(certId, email, parsed.data.downloadProof)) {
      return NextResponse.json({ error: 'Invalid or expired download proof' }, { status: 403 });
    }

    const rows = await db
      .select()
      .from(certificates)
      .where(and(eq(certificates.certId, certId), eq(certificates.memberEmail, email)))
      .limit(1);

    const cert = rows[0];
    if (!cert) {
      return NextResponse.json({ error: 'Certificate not found' }, { status: 404 });
    }
    if (cert.revoked) {
      return NextResponse.json({ error: 'Certificate is revoked' }, { status: 403 });
    }

    const now = new Date();
    await db
      .update(certificates)
      .set({
        downloadCount: sql`${certificates.downloadCount} + 1`,
        firstDownloadedAt: cert.firstDownloadedAt || now,
        lastDownloadedAt: now,
        updatedAt: now,
      })
      .where(eq(certificates.id, cert.id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Public Certificate Download POST error:', error);
    return NextResponse.json({ error: 'Failed to record download' }, { status: 500 });
  }
}
