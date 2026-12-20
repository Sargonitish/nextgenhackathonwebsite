import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import {
  resolveEventForCertificateActor,
  revokeOrReinstateCertificate,
} from '@/lib/certificates-service';
import { revokeBodySchema } from '@/lib/certificates-validation';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { certId: string } }
) {
  try {
    const user = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const parsed = revokeBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid revocation payload' },
        { status: 400 }
      );
    }

    const eventIdParam =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const event = await resolveEventForCertificateActor(eventIdParam, {
      id: user.id,
      name: user.name,
      role: 'admin',
    });

    const updated = await revokeOrReinstateCertificate(
      event.id,
      params.certId,
      { id: user.id, name: user.name, role: 'admin' },
      parsed.data.revoked,
      parsed.data.reason ?? null,
      getClientIp(request)
    );

    revalidatePath('/certificate');
    revalidatePath(`/verify/${params.certId}`);
    return NextResponse.json({ ok: true, certificate: updated });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error?.message === 'CERT_NOT_FOUND') {
      return NextResponse.json({ error: 'Certificate not found' }, { status: 404 });
    }
    console.error('Admin Certificate PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update certificate' }, { status: 500 });
  }
}
