import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { db, organizers } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim();
    const search = searchParams.get('search')?.trim();

    const conditions = [];
    if (status && ['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      conditions.push(
        eq(organizers.status, status as 'pending' | 'approved' | 'rejected' | 'suspended')
      );
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(organizers.name, pattern),
          ilike(organizers.email, pattern),
          ilike(organizers.phone, pattern),
          ilike(organizers.username, pattern),
          ilike(organizers.college, pattern)
        )!
      );
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(organizers)
            .where(and(...conditions))
            .orderBy(desc(organizers.createdAt))
        : await db.select().from(organizers).orderBy(desc(organizers.createdAt));

    const safeRows = rows.map(
      ({ passwordHash: _ph, submittedIp: _ip, sessionVersion: _sv, ...safe }) => safe
    );

    return NextResponse.json({ organizers: withIds(safeRows) });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    return NextResponse.json({ error: 'Failed to fetch organizers' }, { status: 500 });
  }
}
