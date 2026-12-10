import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Event from '@/models/Event';
import EmailLog, { getTodaySentCount } from '@/models/EmailLog';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { isMailConfigured } from '@/lib/mailer';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    await connectDB();

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');
    const status = searchParams.get('status');
    const format = searchParams.get('format');
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 25));

    const event = eventId ? await Event.findById(eventId).lean() : await getActiveEvent();
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const filter: Record<string, any> = { eventId: event._id };
    if (status === 'sent' || status === 'failed') {
      filter.status = status;
    }

    if (format === 'csv') {
      const allLogs = await EmailLog.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
      const header = ['Timestamp', 'Team ID', 'Template', 'Recipients', 'Subject', 'Status', 'Error', 'Triggered By'];
      const rows = allLogs.map((l) => [
        escapeCsvCell(new Date(l.createdAt).toISOString()),
        escapeCsvCell(l.teamId || '-'),
        escapeCsvCell(l.templateKey),
        escapeCsvCell((l.to || []).join('; ')),
        escapeCsvCell(l.subject),
        escapeCsvCell(l.status),
        escapeCsvCell(l.error || ''),
        escapeCsvCell(`${l.triggeredBy?.type || ''}:${l.triggeredBy?.name || ''}`),
      ]);
      const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="hackx-email-logs.csv"',
        },
      });
    }

    const [total, logs, sentToday] = await Promise.all([
      EmailLog.countDocuments(filter),
      EmailLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      getTodaySentCount(event._id),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      sentToday,
      dailyLimit: event.emailSettings?.dailyLimit ?? 450,
      smtpConfigured: isMailConfigured(),
    });
  } catch (error: any) {
    if (error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'SESSION_REVOKED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('GET email logs error:', error);
    return NextResponse.json({ error: 'Failed to load email logs' }, { status: 500 });
  }
}
