import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, events } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rows = await db
      .select({
        id: events.id,
        name: events.name,
        slug: events.slug,
        teamIdPrefix: events.teamIdPrefix,
        branding: events.branding,
        settings: events.settings,
        tracks: events.tracks,
        schedule: events.schedule,
        content: events.content,
      })
      .from(events)
      .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return NextResponse.json({ event: null });
    }

    return NextResponse.json({
      event: {
        _id: row.id,
        id: row.id,
        name: row.name,
        slug: row.slug,
        teamIdPrefix: row.teamIdPrefix,
        branding: row.branding,
        settings: row.settings,
        tracks: row.tracks,
        schedule: row.schedule,
        content: {
          heroTitle: row.content?.heroTitle,
          heroTagline: row.content?.heroTagline,
        },
      },
    });
  } catch (error) {
    console.error('Public site config error:', error);
    return NextResponse.json({ event: null }, { status: 500 });
  }
}
