import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { and, desc, eq } from 'drizzle-orm';
import { db, events, projectSubmissions, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { invalidateActiveEventCache } from '@/lib/activeEvent';
import { normalizeSubmissionConfig, submissionConfigSchema } from '@/lib/submissions';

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
        config: normalizeSubmissionConfig(null),
        submissions: [],
      });
    }

    const rows = await db
      .select({
        id: projectSubmissions.id,
        teamRecordId: projectSubmissions.teamRecordId,
        teamId: projectSubmissions.teamId,
        teamName: teams.teamName,
        track: projectSubmissions.track,
        projectTitle: projectSubmissions.projectTitle,
        tagline: projectSubmissions.tagline,
        description: projectSubmissions.description,
        repoUrl: projectSubmissions.repoUrl,
        demoUrl: projectSubmissions.demoUrl,
        videoUrl: projectSubmissions.videoUrl,
        deckUrl: projectSubmissions.deckUrl,
        techStack: projectSubmissions.techStack,
        submittedByEmail: projectSubmissions.submittedByEmail,
        isFinal: projectSubmissions.isFinal,
        submittedAt: projectSubmissions.submittedAt,
        updatedAt: projectSubmissions.updatedAt,
      })
      .from(projectSubmissions)
      .innerJoin(teams, eq(projectSubmissions.teamRecordId, teams.id))
      .where(eq(projectSubmissions.eventId, event.id))
      .orderBy(desc(projectSubmissions.updatedAt));

    return NextResponse.json({
      eventId: event.id,
      eventName: event.name,
      config: normalizeSubmissionConfig(event.settings?.submissionConfig),
      submissions: rows,
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/submissions error:', error);
    return NextResponse.json({ error: 'Failed to load submissions' }, { status: 500 });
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
      const parsed = submissionConfigSchema.safeParse(body.config);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Invalid submission configuration' },
          { status: 400 }
        );
      }

      const nextSettings = {
        ...event.settings,
        submissionConfig: parsed.data,
      };
      await db
        .update(events)
        .set({ settings: nextSettings, updatedAt: new Date() })
        .where(eq(events.id, event.id));

      invalidateActiveEventCache();
      try {
        revalidatePath('/submit');
        revalidatePath('/projects');
        revalidatePath('/me');
      } catch {}

      return NextResponse.json({ success: true, config: parsed.data });
    }

    if (body.action === 'toggleFinal' && typeof body.submissionId === 'string') {
      const nextFinal = Boolean(body.isFinal);
      const [updated] = await db
        .update(projectSubmissions)
        .set({
          isFinal: nextFinal,
          submittedAt: nextFinal ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(projectSubmissions.id, body.submissionId))
        .returning();

      if (!updated) {
        return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, submission: updated });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('PATCH /api/admin/submissions error:', error);
    return NextResponse.json({ error: 'Failed to update submission' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireRole('admin');
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Submission ID is required' }, { status: 400 });
    }

    const deleted = await db
      .delete(projectSubmissions)
      .where(eq(projectSubmissions.id, id))
      .returning({ id: projectSubmissions.id });

    if (!deleted[0]) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('DELETE /api/admin/submissions error:', error);
    return NextResponse.json({ error: 'Failed to delete submission' }, { status: 500 });
  }
}
