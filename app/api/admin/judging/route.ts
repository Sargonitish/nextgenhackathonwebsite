import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, events, judges, judgeScores } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { unwrapPgError } from '@/lib/dbHelpers';
import { getSiteUrl } from '@/lib/siteUrl';
import {
  createJudgeSchema,
  generateJudgeToken,
  hashJudgeToken,
  judgingConfigSchema,
  normalizeJudgingConfig,
} from '@/lib/judging';

export const dynamic = 'force-dynamic';

async function resolveTargetEvent(eventIdParam: string | null) {
  if (eventIdParam) {
    const rows = await db.select().from(events).where(eq(events.id, eventIdParam)).limit(1);
    return rows[0] || null;
  }
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
    .limit(1);
  return rows[0] || null;
}

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');
    const eventIdParam = request.nextUrl.searchParams.get('event');
    const event = await resolveTargetEvent(eventIdParam);

    if (!event) {
      return NextResponse.json({
        eventId: null,
        eventName: '',
        tracks: [],
        config: normalizeJudgingConfig(null),
        judges: [],
      });
    }

    const [judgeRows, scoreCounts] = await Promise.all([
      db
        .select({
          id: judges.id,
          name: judges.name,
          email: judges.email,
          organization: judges.organization,
          assignedTracks: judges.assignedTracks,
          status: judges.status,
          organizerId: judges.organizerId,
          active: judges.active,
          lastSeenAt: judges.lastSeenAt,
          createdAt: judges.createdAt,
        })
        .from(judges)
        .where(eq(judges.eventId, event.id))
        .orderBy(desc(judges.createdAt)),
      db
        .select({
          judgeId: judgeScores.judgeId,
          total: sql<number>`count(*)::int`,
        })
        .from(judgeScores)
        .where(eq(judgeScores.eventId, event.id))
        .groupBy(judgeScores.judgeId),
    ]);

    const countMap = new Map(scoreCounts.map((s) => [s.judgeId, Number(s.total) || 0]));

    return NextResponse.json({
      eventId: event.id,
      eventName: event.name,
      tracks: (event.tracks || []).map((t) => t.title).filter(Boolean),
      config: normalizeJudgingConfig(event.settings?.judgingConfig),
      judges: judgeRows.map((j) => ({
        ...j,
        scoresCount: countMap.get(j.id) || 0,
      })),
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/judging error:', error);
    return NextResponse.json({ error: 'Failed to load judging workspace' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('admin');
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const event = await resolveTargetEvent(typeof body.eventId === 'string' ? body.eventId : null);
    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const parsed = createJudgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid judge details' },
        { status: 400 }
      );
    }

    const rawToken = generateJudgeToken();
    const tokenHash = hashJudgeToken(rawToken);

    const [created] = await db
      .insert(judges)
      .values({
        eventId: event.id,
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase().trim(),
        organization: parsed.data.organization,
        assignedTracks: parsed.data.assignedTracks,
        tokenHash,
        active: true,
      })
      .returning({
        id: judges.id,
        name: judges.name,
        email: judges.email,
        organization: judges.organization,
        assignedTracks: judges.assignedTracks,
        active: judges.active,
        createdAt: judges.createdAt,
      });

    const inviteUrl = `${getSiteUrl()}/judge?token=${rawToken}`;

    return NextResponse.json(
      {
        success: true,
        judge: { ...created, scoresCount: 0 },
        inviteUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    const pgErr = unwrapPgError(error);
    if (pgErr.code === '23505') {
      return NextResponse.json(
        { error: 'A judge with this email already exists for this edition.' },
        { status: 409 }
      );
    }
    console.error('POST /api/admin/judging error:', error);
    return NextResponse.json({ error: 'Failed to create judge' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireRole('admin');
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    if (body.action === 'updateConfig') {
      const event = await resolveTargetEvent(
        typeof body.eventId === 'string' ? body.eventId : null
      );
      if (!event) {
        return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
      }
      const parsed = judgingConfigSchema.safeParse(body.config);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid judging configuration' },
          { status: 400 }
        );
      }

      await db
        .update(events)
        .set({
          settings: {
            ...event.settings,
            judgingConfig: parsed.data,
          },
          updatedAt: new Date(),
        })
        .where(eq(events.id, event.id));

      invalidateActiveEventCache();
      return NextResponse.json({ success: true, config: parsed.data });
    }

    if (body.action === 'toggleJudge' && typeof body.judgeId === 'string') {
      const nextActive = Boolean(body.active);
      const [updated] = await db
        .update(judges)
        .set({ active: nextActive, updatedAt: new Date() })
        .where(eq(judges.id, body.judgeId))
        .returning({ id: judges.id, active: judges.active });

      if (!updated) {
        return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, judge: updated });
    }

    if (body.action === 'decideJudge' && typeof body.judgeId === 'string') {
      if (body.decision !== 'approve' && body.decision !== 'reject') {
        return NextResponse.json(
          { error: 'Invalid decision. Expected "approve" or "reject".' },
          { status: 400 }
        );
      }
      const decision = body.decision === 'approve' ? 'approved' : 'rejected';
      const [updated] = await db
        .update(judges)
        .set({
          status: decision,
          active: decision === 'approved',
          updatedAt: new Date(),
        })
        .where(eq(judges.id, body.judgeId))
        .returning({ id: judges.id, status: judges.status, active: judges.active });

      if (!updated) {
        return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, judge: updated });
    }

    if (body.action === 'regenerateToken' && typeof body.judgeId === 'string') {
      const rawToken = generateJudgeToken();
      const tokenHash = hashJudgeToken(rawToken);
      const [updated] = await db
        .update(judges)
        .set({ tokenHash, status: 'approved', active: true, updatedAt: new Date() })
        .where(eq(judges.id, body.judgeId))
        .returning({ id: judges.id });

      if (!updated) {
        return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        inviteUrl: `${getSiteUrl()}/judge?token=${rawToken}`,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/admin/judging error:', error);
    return NextResponse.json({ error: 'Failed to update judging settings' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }
    const deleted = await db
      .delete(judges)
      .where(eq(judges.id, id))
      .returning({ id: judges.id });
    if (!deleted[0]) {
      return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('DELETE /api/admin/judging error:', error);
    return NextResponse.json({ error: 'Failed to delete judge' }, { status: 500 });
  }
}
