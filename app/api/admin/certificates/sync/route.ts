import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import {
  resolveEventForCertificateActor,
  syncEligibleCertificates,
} from '@/lib/certificates-service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const eventIdParam =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const event = await resolveEventForCertificateActor(eventIdParam, {
      id: user.id,
      name: user.name,
      role: 'admin',
    });

    const result = await syncEligibleCertificates(event.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Admin Certificates Sync error:', error);
    return NextResponse.json({ error: 'Failed to sync certificates' }, { status: 500 });
  }
}
