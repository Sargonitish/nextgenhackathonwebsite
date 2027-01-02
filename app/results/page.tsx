import type { Metadata } from 'next';
import Link from 'next/link';
import { and, desc, eq, sql } from 'drizzle-orm';
import { Award, Clock, Heart, Home, Medal, Trophy } from 'lucide-react';
import { db, projectSubmissions, projectVotes, teams } from '@/db';
import { getActiveEvent } from '@/lib/activeEvent';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Results & Leaderboard',
  description: 'Official hackathon winners, track awards, and final standings.',
};

interface PeoplesChoiceWinner {
  submissionId: string;
  projectTitle: string;
  tagline: string;
  track: string;
  teamId: string;
  teamName: string;
  voteCount: number;
}

export default async function ResultsPage() {
  let event = null;
  try {
    event = await getActiveEvent();
  } catch {
    event = null;
  }

  const results = event?.content?.results;
  const isPublished = Boolean(results?.published && (results.entries?.length ?? 0) > 0);
  const canShowPeoplesChoice = Boolean(
    event?.id &&
      event.settings?.submissionConfig?.publishGallery &&
      (isPublished || !event.settings?.submissionConfig?.votingOpen)
  );

  let peoplesChoice: PeoplesChoiceWinner | null = null;
  if (canShowPeoplesChoice && event?.id) {
    try {
      const [topVoted] = await db
        .select({
          submissionId: projectSubmissions.id,
          projectTitle: projectSubmissions.projectTitle,
          tagline: projectSubmissions.tagline,
          track: projectSubmissions.track,
          teamId: projectSubmissions.teamId,
          teamName: teams.teamName,
          voteCount: sql<number>`count(${projectVotes.id})::int`,
        })
        .from(projectVotes)
        .innerJoin(projectSubmissions, eq(projectVotes.submissionId, projectSubmissions.id))
        .innerJoin(teams, eq(projectSubmissions.teamRecordId, teams.id))
        .where(
          and(
            eq(projectVotes.eventId, event.id),
            eq(projectSubmissions.isFinal, true)
          )
        )
        .groupBy(
          projectSubmissions.id,
          projectSubmissions.projectTitle,
          projectSubmissions.tagline,
          projectSubmissions.track,
          projectSubmissions.teamId,
          teams.teamName,
          projectSubmissions.submittedAt
        )
        .orderBy(
          desc(sql<number>`count(${projectVotes.id})::int`),
          desc(projectSubmissions.submittedAt)
        )
        .limit(1);

      if (topVoted && Number(topVoted.voteCount) >= 1) {
        peoplesChoice = {
          submissionId: topVoted.submissionId,
          projectTitle: topVoted.projectTitle,
          tagline: topVoted.tagline,
          track: topVoted.track,
          teamId: topVoted.teamId,
          teamName: topVoted.teamName,
          voteCount: Number(topVoted.voteCount),
        };
      }
    } catch {
      peoplesChoice = null;
    }
  }

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-14 sm:py-20">
      <div className="max-w-5xl mx-auto space-y-10">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {event?.name || 'HackX 2026'} {'//'} Official Standings
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
              {results?.heading || 'Final Results & Leaderboard'}
            </h1>
            {results?.note && (
              <p className="font-mono text-xs sm:text-sm text-offwhite/70 max-w-2xl">
                {results.note}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/certificate"
              className="min-h-[40px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90"
            >
              <Award className="w-4 h-4" aria-hidden="true" />
              Certificates
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              Home
            </Link>
          </div>
        </header>

        {!isPublished ? (
          <section className="border border-rule bg-[#12141C] p-8 sm:p-12 text-center space-y-5">
            <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <h2 className="font-display text-2xl font-bold">
                Results Not Published Yet
              </h2>
              <p className="font-mono text-xs sm:text-sm text-offwhite/70 leading-relaxed">
                Judging is either in progress or the organizing committee has not published the official standings yet. Check the live stage timer or return after closing ceremonies.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/live"
                className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
              >
                Open Live Timer
              </Link>
              <Link
                href="/me"
                className="min-h-[44px] px-5 border border-rule bg-[#161923] text-offwhite font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal"
              >
                My Participant Hub
              </Link>
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            {results!.entries.map((entry, idx) => (
              <article
                key={`${entry.rank}-${entry.teamName}-${idx}`}
                className="border border-rule bg-[#12141C] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 shrink-0 border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
                    {idx === 0 ? (
                      <Trophy className="w-6 h-6" aria-hidden="true" />
                    ) : (
                      <Medal className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-widest text-signal font-bold">
                        {entry.rank}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 border border-rule bg-[#0A0B0F] text-offwhite/80">
                        {entry.award}
                      </span>
                      {entry.track && (
                        <span className="font-mono text-[11px] text-offwhite/60">
                          {entry.track}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-offwhite">
                      {entry.teamName}
                    </h2>
                    {entry.projectTitle && (
                      <p className="font-mono text-xs text-offwhite/80">
                        Project: {entry.projectTitle}
                      </p>
                    )}
                    {entry.college && (
                      <p className="font-mono text-[11px] text-offwhite/60">
                        {entry.college}
                      </p>
                    )}
                  </div>
                </div>
                {entry.prize && (
                  <div className="sm:text-right border-t sm:border-t-0 border-rule pt-3 sm:pt-0">
                    <p className="font-mono text-[10px] uppercase text-offwhite/50">
                      Prize
                    </p>
                    <p className="font-display text-lg font-bold text-signal">
                      {entry.prize}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </section>
        )}

        {canShowPeoplesChoice && peoplesChoice && (
          <section className="space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              Audience Vote {'//'} People&apos;s Choice Award
            </p>
            <article className="border border-signal/50 bg-[#12141C] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 border border-signal bg-signal/15 flex items-center justify-center text-signal">
                  <Heart className="w-6 h-6 fill-current" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-widest text-signal font-bold">
                      People&apos;s Choice Award
                    </span>
                    <span className="font-mono text-[11px] px-2 py-0.5 border border-rule bg-[#0A0B0F] text-offwhite/80">
                      {peoplesChoice.track}
                    </span>
                    <span className="font-mono text-[11px] text-offwhite/60">
                      {peoplesChoice.teamId}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-offwhite">
                    {peoplesChoice.projectTitle}
                  </h2>
                  <p className="font-mono text-xs text-offwhite/80">
                    Team: {peoplesChoice.teamName}
                  </p>
                  {peoplesChoice.tagline && (
                    <p className="font-mono text-[11px] text-offwhite/60">
                      {peoplesChoice.tagline}
                    </p>
                  )}
                </div>
              </div>
              <div className="sm:text-right border-t sm:border-t-0 border-rule pt-3 sm:pt-0 space-y-1">
                <p className="font-mono text-[10px] uppercase text-offwhite/50">
                  Community Votes
                </p>
                <p className="font-display text-2xl font-bold text-signal tabular-nums">
                  {peoplesChoice.voteCount} {peoplesChoice.voteCount === 1 ? 'Vote' : 'Votes'}
                </p>
                <Link
                  href="/projects"
                  className="inline-block font-mono text-[11px] text-offwhite/75 hover:text-signal underline"
                >
                  View Project Gallery
                </Link>
              </div>
            </article>
          </section>
        )}
      </div>
    </main>
  );
}
