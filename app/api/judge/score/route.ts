import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, events, judges, judgeScores, teams } from '@/db';
import {
  computeWeightedTotalBps,
  normalizeJudgingConfig,
  verifyJudgeSession,
} from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const cookie = request.cookies.get('judge_session')?.value;
    if (!cookie) {
      return NextResponse.json({ error: 'Judge authentication required' }, { status: 401 });
    }
    const session = await verifyJudgeSession(cookie);
    if (!session) {
      return NextResponse.json({ error: 'Invalid or expired judge session' }, { status: 401 });
    }

    const [judge] = await db
      .select()
      .from(judges)
      .where(eq(judges.id, session.sub))
      .limit(1);

    if (!judge || !judge.active) {
      return NextResponse.json({ error: 'Judge access revoked' }, { status: 403 });
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, judge.eventId))
      .limit(1);

    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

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
      .where(
        and(eq(judgeScores.judgeId, judge.id), eq(judgeScores.teamRecordId, team.id))
      )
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
