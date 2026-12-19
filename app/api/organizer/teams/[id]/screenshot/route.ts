import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, loginLogs, teams } from '@/db';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { getSignedPaymentDownloadUrl } from '@/lib/cloudinary';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireRole('organizer');
    const organizer = user.organizerDoc;
    if (!organizer?.permissions?.managePayments) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to view payment screenshots.' },
        { status: 403 }
      );
    }

    const event = await getActiveEvent({ bypassCache: true });
    if (!event) {
      return NextResponse.json({ error: 'No active event found' }, { status: 404 });
    }

    const teamRows = await db
      .select({ paymentScreenshotId: teams.paymentScreenshotId, teamId: teams.teamId })
      .from(teams)
      .where(and(eq(teams.id, params.id), eq(teams.eventId, event.id)))
      .limit(1);
    const team = teamRows[0];

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (!team.paymentScreenshotId) {
      return NextResponse.json(
        { error: 'No payment screenshot uploaded for this team.' },
        { status: 404 }
      );
    }

    const signedUrl = getSignedPaymentDownloadUrl(team.paymentScreenshotId);
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    const userAgent = request.headers.get('user-agent') || '';
    await db
      .insert(loginLogs)
      .values({
        username: organizer.username || user.name,
        role: 'organizer',
        ip,
        userAgent,
        success: true,
        reason: `ORGANIZER_SCREENSHOT_VIEW:${team.teamId}`,
      })
      .catch((err) => console.error('Failed to log screenshot view:', err));

    return NextResponse.json({ url: signedUrl });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    console.error('Organizer signed payment screenshot error:', error);
    return NextResponse.json(
      { error: 'Failed to generate signed screenshot URL' },
      { status: 500 }
    );
  }
}
