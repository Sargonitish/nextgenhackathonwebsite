import { NextRequest, NextResponse } from 'next/server';
import { sendCertificateEmailChunk } from '@/lib/certificates-service';
import { sendEmailsBodySchema } from '@/lib/certificates-validation';
import {
  authorizeCertificateOrganizer,
  handleOrganizerCertError,
} from '@/lib/organizerCertAuth';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const requestedEventId =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const { actor, event } = await authorizeCertificateOrganizer(request, requestedEventId);
    const parsed = sendEmailsBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid send options' },
        { status: 400 }
      );
    }

    const result = await sendCertificateEmailChunk(
      event.id,
      actor,
      parsed.data,
      getClientIp(request)
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to send certificate emails');
  }
}
