import { NextRequest, NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db, judges, judgeScores, projectSubmissions, teams } from '@/db';
import { resolveActiveJudge } from '@/lib/judgeAuth';
import { normalizeJudgingConfig } from '@/lib/judging';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const resolved = await resolveActiveJudge(request);
    if (!resolved.ok) {
      return NextResponse.json(
        { authenticated: false, error: resolved.error },
        { status: resolved.status }
      );
    }

    const { authMode, judge, event } = resolved.actor;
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

    const ineligibleReasons: Record<string, string> = {};
    const eligibleTeams = teamRows
      .filter((t) => {
        const key = t.teamId.toUpperCase();
        if (t.paymentStatus !== 'free' && t.paymentStatus !== 'verified') {
          ineligibleReasons[key] =
            'Payment is still pending or rejected. Verify payment before judging.';
          return false;
        }
        if (config.requireCheckedIn && !t.checkedIn) {
          ineligibleReasons[key] =
            'Team has not checked in yet. Scan them at /checkin or disable "Require Checked-In" in /judging-admin.';
          return false;
        }
        const sub = subByTeam.get(t.id);
        if (config.requireSubmission && (!sub || !sub.isFinal)) {
          ineligibleReasons[key] =
            'Team has not submitted a final project on /submit yet. Have them finalize on /submit or disable "Require Final Submission" in /judging-admin.';
          return false;
        }
        if (allowedTracks.length > 0 && !allowedTracks.includes(t.track.trim().toLowerCase())) {
          ineligibleReasons[key] =
            `Team is in track "${t.track}", which is outside your assigned tracks.`;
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
      authMode,
      eventName: event.name,
      config: {
        enabled: config.enabled,
        requireSubmission: config.requireSubmission,
        requireCheckedIn: config.requireCheckedIn,
        criteria: config.criteria,
      },
      judge: {
        id: judge.id,
        name: judge.name,
        organization: judge.organization,
        assignedTracks: judge.assignedTracks,
      },
      teams: eligibleTeams,
      ineligibleReasons,
      totalEventTeams: teamRows.length,
    });
  } catch (err) {
    console.error('GET /api/judge/workspace error:', err);
    return NextResponse.json({ error: 'Failed to load judge workspace' }, { status: 500 });
  }
}
