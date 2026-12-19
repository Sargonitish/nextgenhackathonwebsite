import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq } from 'drizzle-orm';
import { db, emailLogs, events } from '@/db';
import { requireRole } from '@/lib/auth';
import { getActiveEvent } from '@/lib/activeEvent';
import { getTodaySentCount, withIds } from '@/lib/dbHelpers';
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

    const { searchParams } = new URL(request.url);
    const eventId = searchParams.get('event');
    const status = searchParams.get('status');
    const format = searchParams.get('format');
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 25));

    const event = eventId
      ? (await db.select().from(events).where(eq(events.id, eventId)).limit(1))[0]
      : await getActiveEvent();

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const conditions = [eq(emailLogs.eventId, event.id)];
    if (status === 'sent' || status === 'failed') {
      conditions.push(eq(emailLogs.status, status));
    }
    const whereClause = and(...conditions);

    if (format === 'csv') {
      const allLogs = await db
        .select()
        .from(emailLogs)
        .where(whereClause)
        .orderBy(desc(emailLogs.createdAt))
        .limit(2000);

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

    const [totalRows, logs, sentToday] = await Promise.all([
      db.select({ value: count() }).from(emailLogs).where(whereClause),
      db
        .select()
        .from(emailLogs)
        .where(whereClause)
        .orderBy(desc(emailLogs.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      getTodaySentCount(event.id),
    ]);

    const total = Number(totalRows[0]?.value ?? 0);

    return NextResponse.json({
      logs: withIds(logs),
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
