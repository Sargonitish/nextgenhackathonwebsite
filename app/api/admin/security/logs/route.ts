import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db, loginLogs } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
    const limit = Math.min(100, Math.max(10, Number.isFinite(rawLimit) ? rawLimit : 50));

    const logs = await db
      .select()
      .from(loginLogs)
      .orderBy(desc(loginLogs.createdAt))
      .limit(limit);

    return NextResponse.json({ logs: withIds(logs) });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/security/logs error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch security logs' },
      { status: 500 }
    );
  }
}
