import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db, events, judges, judgeScores, projectSubmissions, teams } from '@/db';
import { normalizeJudgingConfig, verifyJudgeSession } from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const cookie = request.cookies.get('judge_session')?.value;
    if (!cookie) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const session = await verifyJudgeSession(cookie);
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const [judge] = await db
      .select()
      .from(judges)
      .where(eq(judges.id, session.sub))
      .limit(1);

    if (!judge || !judge.active) {
      return NextResponse.json(
        { authenticated: false, error: 'Judge access revoked' },
        { status: 403 }
      );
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

    await db
      .update(judges)
      .set({ lastSeenAt: new Date() })
      .where(eq(judges.id, judge.id))
      .catch(() => {});

    const [teamRows, subRows, myScoreRows] = await Promise.all([
      db
        .select({
          id: teams.id,
          teamId: teams.teamId,
          teamName: teams.teamName,
          track: teams.track,
          checkedIn: teams.checkedIn,
          paymentStatus: teams.paymentStatus,
        })
        .from(teams)
        .where(eq(teams.eventId, event.id))
        .orderBy(asc(teams.teamId)),
      db
        .select()
        .from(projectSubmissions)
        .where(eq(projectSubmissions.eventId, event.id)),
      db
        .select()
        .from(judgeScores)
        .where(eq(judgeScores.judgeId, judge.id)),
    ]);

    const subByTeam = new Map(subRows.map((s) => [s.teamRecordId, s]));
    const scoreByTeam = new Map(myScoreRows.map((s) => [s.teamRecordId, s]));
    const allowedTracks = Array.isArray(judge.assignedTracks)
      ? judge.assignedTracks.map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];

    const eligibleTeams = teamRows
      .filter((t) => {
        if (t.paymentStatus !== 'free' && t.paymentStatus !== 'verified') return false;
        if (config.requireCheckedIn && !t.checkedIn) return false;
        const sub = subByTeam.get(t.id);
        if (config.requireSubmission && (!sub || !sub.isFinal)) return false;
        if (allowedTracks.length > 0 && !allowedTracks.includes(t.track.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .map((t) => {
        const sub = subByTeam.get(t.id);
        const myScore = scoreByTeam.get(t.id);
        return {
          teamRecordId: t.id,
          teamId: t.teamId,
          teamName: t.teamName,
          track: t.track,
          submission: sub
            ? {
                projectTitle: sub.projectTitle,
                tagline: sub.tagline,
                description: sub.description,
                repoUrl: sub.repoUrl,
                demoUrl: sub.demoUrl,
                videoUrl: sub.videoUrl,
                deckUrl: sub.deckUrl,
                techStack: sub.techStack,
                isFinal: sub.isFinal,
              }
            : null,
          myScore: myScore
            ? {
                criteriaScores: myScore.criteriaScores,
                weightedTotal: myScore.weightedTotal,
                remarks: myScore.remarks,
                isConflictOfInterest: myScore.isConflictOfInterest,
                updatedAt: myScore.updatedAt,
              }
            : null,
        };
      });

    return NextResponse.json({
      authenticated: true,
      eventName: event.name,
      config,
      judge: {
        id: judge.id,
        name: judge.name,
        organization: judge.organization,
        assignedTracks: judge.assignedTracks,
      },
      teams: eligibleTeams,
    });
  } catch (err) {
    console.error('GET /api/judge/workspace error:', err);
    return NextResponse.json({ error: 'Failed to load judge workspace' }, { status: 500 });
  }
}
