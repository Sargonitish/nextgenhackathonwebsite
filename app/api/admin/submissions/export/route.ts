import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db, events, projectSubmissions, teams } from '@/db';
import { getAuthErrorStatus, requireRole } from '@/lib/auth';
import { escapeCsv } from '@/lib/csv';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireRole('admin');

    const eventIdParam = request.nextUrl.searchParams.get('event');
    const eventRows = eventIdParam
      ? await db.select().from(events).where(eq(events.id, eventIdParam)).limit(1)
      : await db
          .select()
          .from(events)
          .where(and(eq(events.isActive, true), eq(events.isArchived, false)))
          .limit(1);
    const event = eventRows[0];

    if (!event) {
      return NextResponse.json({ error: 'Event edition not found' }, { status: 404 });
    }

    const rows = await db
      .select({
        teamId: projectSubmissions.teamId,
        teamName: teams.teamName,
        track: projectSubmissions.track,
        projectTitle: projectSubmissions.projectTitle,
        tagline: projectSubmissions.tagline,
        repoUrl: projectSubmissions.repoUrl,
        demoUrl: projectSubmissions.demoUrl,
        videoUrl: projectSubmissions.videoUrl,
        deckUrl: projectSubmissions.deckUrl,
        techStack: projectSubmissions.techStack,
        submittedByEmail: projectSubmissions.submittedByEmail,
        isFinal: projectSubmissions.isFinal,
        submittedAt: projectSubmissions.submittedAt,
      })
      .from(projectSubmissions)
      .innerJoin(teams, eq(projectSubmissions.teamRecordId, teams.id))
      .where(eq(projectSubmissions.eventId, event.id))
      .orderBy(desc(projectSubmissions.updatedAt));

    const headers = [
      'Team ID',
      'Team Name',
      'Track',
      'Project Title',
      'Tagline',
      'Repo URL',
      'Demo URL',
      'Video URL',
      'Deck URL',
      'Tech Stack',
      'Submitted By',
      'Finalized',
      'Submitted At (IST)',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      const stack = Array.isArray(r.techStack) ? r.techStack.join(' | ') : '';
      const timeStr = r.submittedAt
        ? new Date(r.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : '';
      lines.push(
        [
          escapeCsv(r.teamId),
          escapeCsv(r.teamName),
          escapeCsv(r.track),
          escapeCsv(r.projectTitle),
          escapeCsv(r.tagline),
          escapeCsv(r.repoUrl),
          escapeCsv(r.demoUrl),
          escapeCsv(r.videoUrl),
          escapeCsv(r.deckUrl),
          escapeCsv(stack),
          escapeCsv(r.submittedByEmail),
          r.isFinal ? 'YES' : 'NO',
          escapeCsv(timeStr),
        ].join(',')
      );
    }

    const csv = lines.join('\r\n');
    const safeSlug = (event.slug || 'event').replace(/[^a-zA-Z0-9_-]/g, '');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeSlug}-submissions.csv"`,
      },
    });
  } catch (error) {
    const authErr = getAuthErrorStatus(error);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: authErr.status });
    }
    console.error('GET /api/admin/submissions/export error:', error);
    return NextResponse.json({ error: 'Failed to export submissions' }, { status: 500 });
  }
}
