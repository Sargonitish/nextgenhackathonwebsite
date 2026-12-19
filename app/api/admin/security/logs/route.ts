import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db, loginLogs } from '@/db';
import { requireRole } from '@/lib/auth';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10)));

    const logs = await db
      .select()
      .from(loginLogs)
      .orderBy(desc(loginLogs.createdAt))
      .limit(limit);

    return NextResponse.json({ logs: withIds(logs) });
  } catch (error: any) {
    if (error?.message === 'UNAUTHORIZED' || error?.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json(
      { error: error.message || 'Failed to fetch security logs' },
      { status: 500 }
    );
  }
}
