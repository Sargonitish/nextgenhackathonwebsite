import { NextRequest, NextResponse } from 'next/server';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import {
  resolveEventForCertificateActor,
  sendCertificateEmailChunk,
} from '@/lib/certificates-service';
import { sendEmailsBodySchema } from '@/lib/certificates-validation';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole('admin');
    const body = await request.json().catch(() => ({}));
    const parsed = sendEmailsBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid send options' },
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

    const result = await sendCertificateEmailChunk(
      event.id,
      { id: user.id, name: user.name, role: 'admin' },
      parsed.data,
      getClientIp(request)
    );

    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    if (error?.message === 'EVENT_NOT_FOUND' || error?.message === 'NO_ACTIVE_EVENT') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    console.error('Admin Certificates Send Emails error:', error);
    return NextResponse.json({ error: 'Failed to send certificate emails' }, { status: 500 });
  }
}
