import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  getCertificateDashboardData,
  updateCertificateConfig,
} from '@/lib/certificates-service';
import { certificateConfigPatchSchema } from '@/lib/certificates-validation';
import {
  authorizeCertificateOrganizer,
  handleOrganizerCertError,
} from '@/lib/organizerCertAuth';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function GET(request: NextRequest) {
  try {
    const requestedEventId = request.nextUrl.searchParams.get('event');
    const { event } = await authorizeCertificateOrganizer(request, requestedEventId);
    const data = await getCertificateDashboardData(event.id);
    // Organizers cannot edit global EmailTemplate
    return NextResponse.json({ ...data, emailTemplate: null });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to load organizer certificates');
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const requestedEventId =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const { actor, event } = await authorizeCertificateOrganizer(request, requestedEventId);
    const parsedConfig = certificateConfigPatchSchema.safeParse(body.config || body);
    if (!parsedConfig.success) {
      return NextResponse.json(
        { error: parsedConfig.error.issues[0]?.message || 'Invalid certificate config' },
        { status: 400 }
      );
    }

    const updated = await updateCertificateConfig(
      event.id,
      actor,
      parsedConfig.data,
      null,
      getClientIp(request)
    );

    revalidatePath('/certificate');
    return NextResponse.json({ ok: true, config: updated });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to update certificate config');
  }
}
