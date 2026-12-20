import { NextRequest, NextResponse } from 'next/server';
import { exportCertificatesCsv } from '@/lib/certificates-service';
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
    const { actor, event } = await authorizeCertificateOrganizer(request, requestedEventId);
    const csv = await exportCertificatesCsv(event.id, actor, getClientIp(request));

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${event.slug}-certificates.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: any) {
    return handleOrganizerCertError(error, 'Failed to export certificates CSV');
  }
}
