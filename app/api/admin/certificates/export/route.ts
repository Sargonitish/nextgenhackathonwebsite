import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import {
  exportCertificatesCsv,
  resolveEventForCertificateActor,
} from '@/lib/certificates-service';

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

    const csv = await exportCertificatesCsv(
      event.id,
      { id: user.id, name: user.name, role: 'admin' },
      getClientIp(request)
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${event.slug}-certificates.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Admin Certificates Export error:', error);
    return NextResponse.json({ error: 'Failed to export CSV' }, { status: 500 });
  }
}
