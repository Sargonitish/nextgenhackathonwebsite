import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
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

export function handleOrganizerCertError(error: any, fallbackMessage: string) {
  const msg = error?.message || '';
  if (
    msg === 'UNAUTHORIZED' ||
    msg === 'SESSION_REVOKED' ||
    msg === 'ACCOUNT_LOCKED' ||
    msg === 'ORGANIZER_NOT_APPROVED'
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (
    msg === 'FORBIDDEN' ||
    msg === 'NO_CERT_PERMISSION' ||
    msg === 'FORBIDDEN_EVENT'
  ) {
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
