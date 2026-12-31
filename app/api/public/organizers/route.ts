import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, organizers as organizersTable } from '@/db';
import { withIds } from '@/lib/dbHelpers';

export const dynamic = 'force-dynamic';

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60',
};

export async function GET() {
  try {
    const rows = await db
      .select({
        id: organizersTable.id,
        name: organizersTable.name,
        type: organizersTable.type,
        duty: organizersTable.duty,
        photoUrl: organizersTable.photoUrl,
        phone: organizersTable.phone,
        email: organizersTable.email,
        department: organizersTable.department,
        college: organizersTable.college,
        yearOrDesignation: organizersTable.yearOrDesignation,
      })
      .from(organizersTable)
      .where(and(eq(organizersTable.status, 'approved'), eq(organizersTable.showOnWebsite, true)));

    return NextResponse.json({ organizers: withIds(rows) }, { headers: PUBLIC_CACHE_HEADERS });
  } catch (error) {
    console.error('Public Organizers error:', error);
    return NextResponse.json({ organizers: [] }, { status: 500 });
  }
}
