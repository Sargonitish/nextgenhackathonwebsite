import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import {
  getCertificateDashboardData,
  resolveEventForCertificateActor,
  updateCertificateConfig,
} from '@/lib/certificates-service';
import {
  certificateConfigPatchSchema,
  emailTemplatePatchSchema,
} from '@/lib/certificates-validation';

export const dynamic = 'force-dynamic';

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireRole('admin');
    const eventIdParam = request.nextUrl.searchParams.get('event');
    const event = await resolveEventForCertificateActor(eventIdParam, {
      id: user.id,
      name: user.name,
      role: 'admin',
    });

    const data = await getCertificateDashboardData(event.id);
    return NextResponse.json(data);
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    if (error?.message === 'EVENT_NOT_FOUND' || error?.message === 'NO_ACTIVE_EVENT') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    console.error('Admin Certificates GET error:', error);
    return NextResponse.json({ error: 'Failed to load certificates' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireRole('admin');
    const body = await request.json();
    const eventIdParam =
      typeof body.eventId === 'string'
        ? body.eventId
        : request.nextUrl.searchParams.get('event');

    const parsedConfig = certificateConfigPatchSchema.safeParse(body.config || body);
    if (!parsedConfig.success) {
      return NextResponse.json(
        { error: parsedConfig.error.issues[0]?.message || 'Invalid certificate config' },
        { status: 400 }
      );
    }

    const parsedEmailTpl = body.emailTemplate
      ? emailTemplatePatchSchema.safeParse(body.emailTemplate)
      : { success: true as const, data: null };
    if (!parsedEmailTpl.success) {
      return NextResponse.json(
        { error: parsedEmailTpl.error.issues[0]?.message || 'Invalid email template' },
        { status: 400 }
      );
    }

    const event = await resolveEventForCertificateActor(eventIdParam, {
      id: user.id,
      name: user.name,
      role: 'admin',
    });

    const updated = await updateCertificateConfig(
      event.id,
      { id: user.id, name: user.name, role: 'admin' },
      parsedConfig.data,
      parsedEmailTpl.data || null,
      getClientIp(request)
    );

    revalidatePath('/certificate');
    return NextResponse.json({ ok: true, config: updated });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    if (error?.message === 'EVENT_NOT_FOUND' || error?.message === 'NO_ACTIVE_EVENT') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    console.error('Admin Certificates PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update certificate config' }, { status: 500 });
  }
}
