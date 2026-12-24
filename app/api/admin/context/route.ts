import { NextResponse } from 'next/server';
import { count, desc, eq } from 'drizzle-orm';
import { db, events, organizers } from '@/db';
import { requireRole, getAuthErrorStatus } from '@/lib/auth';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await requireRole('admin');

    const [eventRows, pendingRows] = await Promise.all([
      db
        .select({
          id: events.id,
          name: events.name,
          slug: events.slug,
          isActive: events.isActive,
          isArchived: events.isArchived,
        })
        .from(events)
        .orderBy(desc(events.createdAt)),
      db.select({ value: count() }).from(organizers).where(eq(organizers.status, 'pending')),
    ]);

    return NextResponse.json({
      admin: { name: auth.name },
      events: withIds(eventRows),
      pendingOrganizersCount: Number(pendingRows[0]?.value ?? 0),
    });
  } catch (error: any) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin Context Error:', error);
    return NextResponse.json({ error: 'Failed to fetch admin context' }, { status: 500 });
  }
}
