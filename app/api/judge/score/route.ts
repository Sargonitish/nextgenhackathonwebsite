import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, judgeScores, projectSubmissions, teams } from '@/db';
import { resolveActiveJudge } from '@/lib/judgeAuth';
import { computeWeightedTotalBps, normalizeJudgingConfig } from '@/lib/judging';
import { recordMetric } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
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

    if (team.paymentStatus !== 'free' && team.paymentStatus !== 'verified') {
      return NextResponse.json(
        { error: 'This team is not eligible for judging because payment is not verified.' },
        { status: 403 }
      );
    }

    if (config.requireCheckedIn && !team.checkedIn) {
      return NextResponse.json(
        { error: 'This team must be checked in before it can be scored.' },
        { status: 403 }
      );
    }

    if (config.requireSubmission) {
      const [sub] = await db
        .select({ id: projectSubmissions.id, isFinal: projectSubmissions.isFinal })
        .from(projectSubmissions)
        .where(
          and(
            eq(projectSubmissions.eventId, event.id),
            eq(projectSubmissions.teamRecordId, team.id)
          )
        )
        .limit(1);

      if (!sub || !sub.isFinal) {
        return NextResponse.json(
          { error: 'This team has not submitted a final project yet.' },
          { status: 403 }
        );
      }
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

    const [saved] = await db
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
      .onConflictDoUpdate({
        target: [judgeScores.judgeId, judgeScores.teamRecordId],
        set: {
          criteriaScores: cleanScores,
          weightedTotal,
          remarks,
          isConflictOfInterest: isConflict,
          updatedAt: now,
        },
      })
      .returning();

    recordMetric('hackx.judge.score_outcome', 1, {
      outcome: 'success',
      conflict: isConflict,
    });
    recordMetric('hackx.judge.score_duration_ms', Math.round(performance.now() - startedAt), {
      outcome: 'success',
    });

    return NextResponse.json({ success: true, score: saved });
  } catch (err) {
    recordMetric('hackx.judge.score_outcome', 1, { outcome: 'error' });
    recordMetric('hackx.judge.score_duration_ms', Math.round(performance.now() - startedAt), {
      outcome: 'error',
    });
    console.error('POST /api/judge/score error:', err);
    return NextResponse.json({ error: 'Failed to save score' }, { status: 500 });
  }
}
