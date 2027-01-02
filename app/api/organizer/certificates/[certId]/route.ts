import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revokeOrReinstateCertificate } from '@/lib/certificates-service';
import { revokeBodySchema } from '@/lib/certificates-validation';
import {
  authorizeCertificateOrganizer,
  handleOrganizerCertError,
} from '@/lib/organizerCertAuth';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ certId: string }> }
) {
  try {
    const resolvedParams = await params;
    const body = await request.json().catch(() => ({}));
    const requestedEventId =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const { actor, event } = await authorizeCertificateOrganizer(request, requestedEventId);
    const parsed = revokeBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid revocation payload' },
        { status: 400 }
      );
    }

    const updated = await revokeOrReinstateCertificate(
      event.id,
      resolvedParams.certId,
      actor,
      parsed.data.revoked,
      parsed.data.reason ?? null,
      getClientIp(request)
    );

    revalidatePath('/certificate');
    revalidatePath(`/verify/${resolvedParams.certId}`);
    return NextResponse.json({ ok: true, certificate: updated });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to update certificate status');
  }
}
