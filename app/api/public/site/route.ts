import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { pickPublicEventSettings } from '@/lib/publicEvent';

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
      return NextResponse.json({
        event: null,
        trackCounts: {},
        remainingSlots: null,
      });
    }

    const groupedTracks = await db
      .select({
        track: teams.track,
        total: count(),
      })
      .from(teams)
      .where(eq(teams.eventId, row.id))
      .groupBy(teams.track);

    const trackCounts: Record<string, number> = {};
    const canonicalByLower = new Map<string, string>();
    for (const t of row.tracks || []) {
      if (t?.title) {
        const canonical = t.title.trim();
        canonicalByLower.set(canonical.toLowerCase(), t.title);
        trackCounts[t.title] = 0;
      }
    }

    let registeredCount = 0;
    for (const group of groupedTracks) {
      const groupTotal = Number(group.total ?? 0);
      registeredCount += groupTotal;
      const rawTrack = (group.track || '').trim();
      if (!rawTrack) continue;
      const canonicalTitle = canonicalByLower.get(rawTrack.toLowerCase()) || rawTrack;
      trackCounts[canonicalTitle] = (trackCounts[canonicalTitle] || 0) + groupTotal;
    }

    const maxTeams = row.settings?.maxTeams;
    const remainingSlots =
      typeof maxTeams === 'number' && maxTeams > 0
        ? Math.max(0, maxTeams - registeredCount)
        : null;

    const publicSettings = pickPublicEventSettings(row.settings);

    return NextResponse.json({
      event: {
        _id: row.id,
        id: row.id,
        name: row.name,
        slug: row.slug,
        teamIdPrefix: row.teamIdPrefix,
        branding: row.branding,
        settings: publicSettings,
        tracks: row.tracks,
        schedule: row.schedule,
        registeredCount,
        remainingSlots,
        trackCounts,
        content: {
          heroTitle: row.content?.heroTitle,
          heroTagline: row.content?.heroTagline,
        },
      },
      trackCounts,
      remainingSlots,
    });
  } catch (error) {
    console.error('Public site config error:', error);
    return NextResponse.json(
      { event: null, trackCounts: {}, remainingSlots: null },
      { status: 500 }
    );
  }
}
