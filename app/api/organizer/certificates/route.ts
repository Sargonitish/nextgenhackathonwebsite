import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { db, events } from '@/db';
import { getAuthErrorStatus } from '@/lib/auth';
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

async function ensureActiveUnarchivedEventId(eventId: string): Promise<boolean> {
  const activeRows = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
    .limit(1);
  return activeRows[0]?.id === eventId;
}

export async function GET(request: NextRequest) {
  try {
    const requestedEventId = request.nextUrl.searchParams.get('event');
    const { event } = await authorizeCertificateOrganizer(request, requestedEventId);
    if (event.isArchived || !(await ensureActiveUnarchivedEventId(event.id))) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }
    const data = await getCertificateDashboardData(event.id);
    // Organizers cannot edit global EmailTemplate
    return NextResponse.json({ ...data, emailTemplate: null });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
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
    if (event.isArchived || !(await ensureActiveUnarchivedEventId(event.id))) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }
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
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return handleOrganizerCertError(error, 'Failed to update certificate config');
  }
}
