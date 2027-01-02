import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { db, events, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function deriveTrackPrefix(trackTitle: string, usedPrefixes: Set<string>): string {
  const normalized = (trackTitle || '').trim();
  const lower = normalized.toLowerCase();

  let candidate = '';
  if (/\bai\b|artificial intelligence|machine learning|\bml\b|deep learning|agent/i.test(lower)) {
    candidate = 'AI';
  } else if (/\bweb\b|full[- ]?stack|frontend|cloud|saas/i.test(lower)) {
    candidate = 'WEB';
  } else if (/cyber|security|infosec|privacy|crypto/i.test(lower)) {
    candidate = 'SEC';
  } else if (/\biot\b|hardware|robotics|embedded|sensor/i.test(lower)) {
    candidate = 'IOT';
  } else if (/fintech|finance|blockchain|web3|defi|payment/i.test(lower)) {
    candidate = 'FIN';
  } else if (/health|medtech|medical|bio|clinic/i.test(lower)) {
    candidate = 'MED';
  } else if (/edtech|education|learning|campus/i.test(lower)) {
    candidate = 'EDU';
  } else if (/climate|sustain|green|energy|agri/i.test(lower)) {
    candidate = 'ECO';
  } else if (/\bopen\b|general|wildcard/i.test(lower)) {
    candidate = 'OPN';
  } else {
    const words = normalized
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0 && !['and', 'the', 'for', 'of', 'in', 'to'].includes(w.toLowerCase()));

    if (words.length >= 2) {
      candidate = words
        .slice(0, 3)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
    } else if (words.length === 1) {
      candidate = words[0].slice(0, 3).toUpperCase();
    } else {
      candidate = 'BAY';
    }
  }

  if (!candidate) candidate = 'BAY';

  if (!usedPrefixes.has(candidate)) {
    usedPrefixes.add(candidate);
    return candidate;
  }

  for (let suffix = 2; suffix <= 99; suffix++) {
    const next = `${candidate.slice(0, 3)}${suffix}`;
    if (!usedPrefixes.has(next)) {
      usedPrefixes.add(next);
      return next;
    }
  }

  return 'BAY';
}

export async function PATCH(request: NextRequest) {
  try {
    await requireRole('admin');

    const { searchParams } = new URL(request.url);
    let body: { eventId?: string; onlyUnassigned?: boolean } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const requestedEventId = body.eventId || searchParams.get('event') || '';
    const onlyUnassigned = body.onlyUnassigned !== false;

    const eventRows = requestedEventId
      ? await db.select().from(events).where(eq(events.id, requestedEventId)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);

    const event = eventRows[0];
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const allTeams = await db
      .select({
        id: teams.id,
        teamId: teams.teamId,
        track: teams.track,
        tableNumber: teams.tableNumber,
        createdAt: teams.createdAt,
      })
      .from(teams)
      .where(eq(teams.eventId, event.id))
      .orderBy(asc(teams.createdAt), asc(teams.teamId));

    if (allTeams.length === 0) {
      return NextResponse.json({
        updatedCount: 0,
        totalTeams: 0,
        onlyUnassigned,
      });
    }

    // Group teams by track while preserving configured track order first
    const teamsByTrack = new Map<string, typeof allTeams>();
    for (const configuredTrack of event.tracks || []) {
      const title = (configuredTrack.title || '').trim();
      if (title && !teamsByTrack.has(title)) {
        teamsByTrack.set(title, []);
      }
    }

    for (const team of allTeams) {
      const trackTitle = (team.track || 'General').trim() || 'General';
      const list = teamsByTrack.get(trackTitle) ?? [];
      list.push(team);
      teamsByTrack.set(trackTitle, list);
    }

    // Track already-occupied table numbers when preserving manual assignments
    const occupiedTables = new Set<string>();
    if (onlyUnassigned) {
      for (const team of allTeams) {
        const existing = (team.tableNumber || '').trim().toUpperCase();
        if (existing) occupiedTables.add(existing);
      }
    }

    const usedPrefixes = new Set<string>();
    const updates: Array<{ id: string; tableNumber: string }> = [];

    for (const [trackTitle, trackTeams] of Array.from(teamsByTrack.entries())) {
      if (trackTeams.length === 0) continue;
      const prefix = deriveTrackPrefix(trackTitle, usedPrefixes);
      let seq = 1;

      for (const team of trackTeams) {
        const existing = (team.tableNumber || '').trim();
        if (onlyUnassigned && existing) {
          continue;
        }

        let assigned = `${prefix}-${String(seq).padStart(2, '0')}`;
        while (occupiedTables.has(assigned.toUpperCase())) {
          seq += 1;
          assigned = `${prefix}-${String(seq).padStart(2, '0')}`;
        }
        occupiedTables.add(assigned.toUpperCase());
        seq += 1;

        if (existing !== assigned) {
          updates.push({ id: team.id, tableNumber: assigned });
        }
      }
    }

    if (updates.length > 0) {
      const now = new Date();
      await db.transaction(async (tx) => {
        for (const item of updates) {
          await tx
            .update(teams)
            .set({ tableNumber: item.tableNumber, updatedAt: now })
            .where(eq(teams.id, item.id));
        }
      });
    }

    return NextResponse.json({
      updatedCount: updates.length,
      totalTeams: allTeams.length,
      onlyUnassigned,
    });
  } catch (error: unknown) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('Admin Auto-Assign Tables Error:', error);
    return NextResponse.json(
      { error: 'Failed to auto-assign table numbers' },
      { status: 500 }
    );
  }
}
