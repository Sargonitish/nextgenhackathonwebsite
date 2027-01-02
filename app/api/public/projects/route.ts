import { NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, projectSubmissions, projectVotes, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';
import { normalizeSubmissionConfig, type PublicProjectCard } from '@/lib/submissions';

export const dynamic = 'force-dynamic';

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60',
};

export async function GET() {
  try {
    const activeEvent = await getActiveEvent({ bypassCache: true });
    if (!activeEvent) {
      return NextResponse.json(
        {
          eventName: 'HackX 2026',
          published: false,
          votingOpen: false,
          tracks: [],
          projects: [],
        },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const config = normalizeSubmissionConfig(activeEvent.settings?.submissionConfig);
    if (!config.publishGallery) {
      return NextResponse.json(
        {
          eventName: activeEvent.name,
          published: false,
          votingOpen: false,
          tracks: (activeEvent.tracks || []).map((t) => t.title).filter(Boolean),
          projects: [],
        },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const [rows, voteRows] = await Promise.all([
      db
        .select({
          id: projectSubmissions.id,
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
          submittedAt: projectSubmissions.submittedAt,
        })
        .from(projectSubmissions)
        .innerJoin(teams, eq(projectSubmissions.teamRecordId, teams.id))
        .where(
          and(
            eq(projectSubmissions.eventId, activeEvent.id),
            eq(projectSubmissions.isFinal, true)
          )
        )
        .orderBy(desc(projectSubmissions.submittedAt)),
      db
        .select({
          submissionId: projectVotes.submissionId,
          voteCount: sql<number>`count(*)::int`,
        })
        .from(projectVotes)
        .where(eq(projectVotes.eventId, activeEvent.id))
        .groupBy(projectVotes.submissionId),
    ]);

    const voteCounts = new Map<string, number>();
    for (const vr of voteRows) {
      voteCounts.set(vr.submissionId, Number(vr.voteCount) || 0);
    }

    const projects: PublicProjectCard[] = rows.map((r) => ({
      id: r.id,
      teamId: r.teamId,
      teamName: r.teamName,
      track: r.track,
      projectTitle: r.projectTitle,
      tagline: r.tagline,
      description: r.description,
      repoUrl: r.repoUrl,
      demoUrl: r.demoUrl,
      videoUrl: r.videoUrl,
      deckUrl: r.deckUrl,
      techStack: Array.isArray(r.techStack) ? r.techStack : [],
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
      voteCount: voteCounts.get(r.id) ?? 0,
    }));

    return NextResponse.json(
      {
        eventName: activeEvent.name,
        published: true,
        votingOpen: Boolean(config.votingOpen),
        tracks: (activeEvent.tracks || []).map((t) => t.title).filter(Boolean),
        projects,
      },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (err) {
    console.error('GET /api/public/projects error:', err);
    return NextResponse.json({ error: 'Failed to load project showcase' }, { status: 500 });
  }
}
