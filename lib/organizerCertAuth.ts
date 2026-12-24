import { NextRequest, NextResponse } from 'next/server';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { resolveEventForCertificateActor } from '@/lib/certificates-service';

export async function authorizeCertificateOrganizer(
  request: NextRequest,
  requestedEventId?: string | null
) {
  const user = await requireRole('organizer');
  if (!user.organizerDoc?.permissions?.manageCertificates) {
    throw new Error('NO_CERT_PERMISSION');
  }

  const event = await resolveEventForCertificateActor(requestedEventId, {
    id: user.id,
    name: user.name,
    role: 'organizer',
  });

  return {
    actor: {
      id: user.id,
      name: user.name,
      role: 'organizer' as const,
    },
    event,
  };
}

export function handleOrganizerCertError(error: unknown, fallbackMessage: string) {
  const authErr = getAuthErrorStatus(error);
  if (authErr) {
    return NextResponse.json({ error: authErr.message }, { status: authErr.status });
  }
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
  if (msg === 'NO_CERT_PERMISSION' || msg === 'FORBIDDEN_EVENT') {
    return NextResponse.json(
      { error: 'Forbidden: certificate management permission required for this event' },
      { status: 403 }
    );
  }
  if (msg === 'CERT_NOT_FOUND' || msg === 'NO_ACTIVE_EVENT') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
