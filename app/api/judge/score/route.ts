import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, judgeScores, teams } from '@/db';
import { resolveActiveJudge } from '@/lib/judgeAuth';
import { computeWeightedTotalBps, normalizeJudgingConfig } from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const resolved = await resolveActiveJudge(request);
    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }

    const { judge, event } = resolved.actor;
    const config = normalizeJudgingConfig(event.settings?.judgingConfig);
    if (!config.enabled) {
      return NextResponse.json(
        { error: 'Judging is currently paused or closed by the organizers.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || typeof body.teamRecordId !== 'string') {
      return NextResponse.json({ error: 'Invalid score payload' }, { status: 400 });
    }

    const [team] = await db
      .select()
      .from(teams)
      .where(and(eq(teams.id, body.teamRecordId), eq(teams.eventId, event.id)))
      .limit(1);

    if (!team) {
      return NextResponse.json({ error: 'Team not found in this event' }, { status: 404 });
    }

    const allowedTracks = Array.isArray(judge.assignedTracks)
      ? judge.assignedTracks.map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];
    if (allowedTracks.length > 0 && !allowedTracks.includes(team.track.trim().toLowerCase())) {
      return NextResponse.json(
        { error: 'You are not assigned to judge this track.' },
        { status: 403 }
      );
    }

    const isConflict = Boolean(body.isConflictOfInterest);
    const remarks =
      typeof body.remarks === 'string' ? body.remarks.trim().slice(0, 1500) : '';

    const rawScores =
      body.criteriaScores && typeof body.criteriaScores === 'object'
        ? (body.criteriaScores as Record<string, unknown>)
        : {};

    const cleanScores: Record<string, number> = {};
    for (const c of config.criteria) {
      const val = Number(rawScores[c.id] ?? 0);
      if (!Number.isFinite(val)) {
        return NextResponse.json({ error: `Invalid score for ${c.label}` }, { status: 400 });
      }
      cleanScores[c.id] = Math.max(0, Math.min(c.maxScore, Math.round(val * 10) / 10));
    }

    const weightedTotal = isConflict ? 0 : computeWeightedTotalBps(config.criteria, cleanScores);
    const now = new Date();

    const [existing] = await db
      .select()
      .from(judgeScores)
      .where(and(eq(judgeScores.judgeId, judge.id), eq(judgeScores.teamRecordId, team.id)))
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(judgeScores)
        .set({
          criteriaScores: cleanScores,
          weightedTotal,
          remarks,
          isConflictOfInterest: isConflict,
          updatedAt: now,
        })
        .where(eq(judgeScores.id, existing.id))
        .returning();

      return NextResponse.json({ success: true, score: updated });
    }

    const [inserted] = await db
      .insert(judgeScores)
      .values({
        eventId: event.id,
        judgeId: judge.id,
        teamRecordId: team.id,
        criteriaScores: cleanScores,
        weightedTotal,
        remarks,
        isConflictOfInterest: isConflict,
        submittedAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json({ success: true, score: inserted }, { status: 201 });
  } catch (err) {
    console.error('POST /api/judge/score error:', err);
    return NextResponse.json({ error: 'Failed to save score' }, { status: 500 });
  }
}
