'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  FileText,
  FolderGit2,
  Globe,
  Heart,
  Home,
  Loader2,
  RefreshCw,
  Search,
  Trophy,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import type { PublicProjectCard } from '@/lib/submissions';

interface ProjectsResponse {
  eventName: string;
  published: boolean;
  votingOpen?: boolean;
  tracks: string[];
  projects: PublicProjectCard[];
}

export default function PublicProjectsShowcasePage() {
  const { user, login } = useStudentAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [data, setData] = useState<ProjectsResponse | null>(null);
  const [selectedTrack, setSelectedTrack] = useState('all');
  const [sortBy, setSortBy] = useState<'recent' | 'votes'>('recent');
  const [search, setSearch] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [votedSubmissionId, setVotedSubmissionId] = useState<string | null>(null);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [pendingVoteId, setPendingVoteId] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/public/projects', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError(
          (typeof json?.error === 'string' && json.error) ||
            `Failed to load project gallery (HTTP ${res.status})`
        );
        return;
      }
      setData(json as ProjectsResponse);
    } catch {
      setLoadError('Network error while loading the project gallery. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMyVote = useCallback(async (token?: string): Promise<string | null> => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/public/projects/vote', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const loadedVotedId =
          typeof json?.votedSubmissionId === 'string' ? json.votedSubmissionId : null;
        setIsAuthenticated(Boolean(json?.authenticated));
        setVotedSubmissionId(loadedVotedId);
        return loadedVotedId;
      }
    } catch {
      // Non-critical; keep existing state on transient network failure
    }
    return null;
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    loadMyVote(user?.token);
  }, [loadMyVote, user?.token]);

  const submitVoteAction = useCallback(
    async (
      submissionId: string,
      tokenOverride?: string,
      currentVotedIdOverride?: string | null
    ) => {
      const authToken = tokenOverride ?? user?.token;
      const effectiveVotedId =
        currentVotedIdOverride !== undefined ? currentVotedIdOverride : votedSubmissionId;
      const isRemoving = effectiveVotedId === submissionId;
      const previousVotedId = effectiveVotedId;

      setVotingId(submissionId);
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        if (!isRemoving) headers['Content-Type'] = 'application/json';

        const res = await fetch('/api/public/projects/vote', {
          method: isRemoving ? 'DELETE' : 'POST',
          headers,
          credentials: 'include',
          body: isRemoving ? undefined : JSON.stringify({ submissionId }),
        });

        const json = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setIsAuthenticated(false);
          setPendingVoteId(submissionId);
          setShowSignInModal(true);
          return;
        }
        if (!res.ok) {
          toast.error(
            (typeof json?.error === 'string' && json.error) || 'Could not update your vote.'
          );
          return;
        }

        setIsAuthenticated(true);
        if (isRemoving) {
          setVotedSubmissionId(null);
          const nextCount = typeof json?.voteCount === 'number' ? json.voteCount : undefined;
          setData((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              projects: prev.projects.map((p) =>
                p.id === submissionId
                  ? { ...p, voteCount: nextCount ?? Math.max(0, (p.voteCount ?? 0) - 1) }
                  : p
              ),
            };
          });
          toast.success('Vote removed.');
        } else {
          const nextCount = typeof json?.voteCount === 'number' ? json.voteCount : undefined;
          setVotedSubmissionId(submissionId);
          setData((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              projects: prev.projects.map((p) => {
                if (p.id === submissionId) {
                  return { ...p, voteCount: nextCount ?? (p.voteCount ?? 0) + 1 };
                }
                if (previousVotedId && p.id === previousVotedId) {
                  return { ...p, voteCount: Math.max(0, (p.voteCount ?? 0) - 1) };
                }
                return p;
              }),
            };
          });
          toast.success(previousVotedId ? 'Vote switched to this project.' : 'Vote recorded.');
        }
      } catch {
        toast.error('Network error while updating your vote.');
      } finally {
        setVotingId(null);
      }
    },
    [user?.token, votedSubmissionId]
  );

  const handleVoteClick = (submissionId: string) => {
    if (votingId) return;
    if (!data?.votingOpen) return;
    if (!isAuthenticated && !user) {
      setPendingVoteId(submissionId);
      setShowSignInModal(true);
      return;
    }
    void submitVoteAction(submissionId);
  };

  const handleGoogleSuccess = async (googleUser: GoogleVerifiedUser) => {
    await login(googleUser);
    setIsAuthenticated(true);
    setShowSignInModal(false);
    const targetId = pendingVoteId;
    setPendingVoteId(null);
    const loadedVotedId = await loadMyVote(googleUser.token);
    if (targetId) {
      await submitVoteAction(targetId, googleUser.token, loadedVotedId);
    }
  };

  const filteredProjects = useMemo(() => {
    const items = data?.projects || [];
    const q = search.trim().toLowerCase();
    const matched = items.filter((p) => {
      if (selectedTrack !== 'all' && p.track !== selectedTrack) return false;
      if (!q) return true;
      return (
        p.projectTitle.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'votes') {
      return [...matched].sort((a, b) => {
        const diff = (b.voteCount ?? 0) - (a.voteCount ?? 0);
        if (diff !== 0) return diff;
        const aTime = a.submittedAt ? Date.parse(a.submittedAt) : 0;
        const bTime = b.submittedAt ? Date.parse(b.submittedAt) : 0;
        return bTime - aTime;
      });
    }

    return matched;
  }, [data?.projects, selectedTrack, search, sortBy]);

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {data?.eventName || 'HackX 2026'} {'//'} Project Gallery
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
              Built at {data?.eventName || 'HackX'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/results"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              Results
            </Link>
            <Link
              href="/submit"
              className="min-h-[40px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              Submit Project
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Home
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="border border-rule bg-[#12141C] p-12 flex items-center justify-center gap-3 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
            <span>Loading project gallery...</span>
          </div>
        ) : loadError ? (
          <section
            role="alert"
            className="border border-red-500/40 bg-red-500/10 p-8 text-center space-y-4"
          >
            <div className="w-12 h-12 mx-auto border border-red-500/40 bg-red-500/10 flex items-center justify-center text-red-300">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold text-offwhite">
              Could Not Load Project Gallery
            </h2>
            <p className="font-mono text-xs text-offwhite/80 max-w-md mx-auto">{loadError}</p>
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadProjects}
                className="min-h-[42px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </section>
        ) : !data?.published ? (
          <section className="border border-rule bg-[#12141C] p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold">Showcase Opens After Judging</h2>
            <p className="font-mono text-xs text-offwhite/70 max-w-md mx-auto">
              Submitted projects will appear here once the organizing committee publishes the public showcase gallery.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                href="/submit"
                className="min-h-[42px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center"
              >
                Participant Submission
              </Link>
              <Link
                href="/live"
                className="min-h-[42px] px-4 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center"
              >
                Live Stage
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {data.votingOpen && (
              <div className="border border-signal/40 bg-signal/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-offwhite">
                  <Heart className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="text-signal uppercase tracking-wider">
                      People&apos;s Choice Voting is Live:
                    </strong>{' '}
                    Cast 1 vote for your favorite project (self-team voting is blocked).
                  </span>
                </div>
                {!isAuthenticated && !user && (
                  <button
                    type="button"
                    onClick={() => setShowSignInModal(true)}
                    className="px-3 py-1.5 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider text-[11px] shrink-0 cursor-pointer"
                  >
                    Sign In to Vote
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTrack('all')}
                  className={`px-3 py-1.5 font-mono text-xs border cursor-pointer ${
                    selectedTrack === 'all'
                      ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                      : 'border-rule bg-[#12141C] text-offwhite/75 hover:border-offwhite/40'
                  }`}
                >
                  All Tracks ({data.projects.length})
                </button>
                {(data.tracks || []).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTrack(t)}
                    className={`px-3 py-1.5 font-mono text-xs border cursor-pointer ${
                      selectedTrack === t
                        ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                        : 'border-rule bg-[#12141C] text-offwhite/75 hover:border-offwhite/40'
                    }`}
                  >
                    {t}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSortBy((prev) => (prev === 'votes' ? 'recent' : 'votes'))}
                  className={`px-3 py-1.5 font-mono text-xs border inline-flex items-center gap-1.5 cursor-pointer ${
                    sortBy === 'votes'
                      ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                      : 'border-rule bg-[#12141C] text-offwhite/75 hover:border-signal'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${sortBy === 'votes' ? 'fill-current' : 'text-signal'}`}
                    aria-hidden="true"
                  />
                  Most Voted
                </button>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-offwhite/40 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search project, team, stack..."
                  className="w-full pl-9 pr-3 py-2 bg-[#12141C] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal"
                />
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-offwhite/65">
                No matching finalized projects found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredProjects.map((project) => (
                  <article
                    key={project.id}
                    className="border border-rule bg-[#12141C] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border border-signal/40 bg-signal/10 text-signal font-bold">
                          {project.track}
                        </span>
                        <span className="font-mono text-[11px] text-offwhite/55">
                          {project.teamName} ({project.teamId})
                        </span>
                      </div>

                      <div>
                        <h2 className="font-display text-xl font-bold text-offwhite">
                          {project.projectTitle}
                        </h2>
                        {project.tagline && (
                          <p className="font-mono text-xs text-offwhite/80 mt-1">
                            {project.tagline}
                          </p>
                        )}
                      </div>

                      {project.description && (
                        <p className="text-xs text-offwhite/70 leading-relaxed line-clamp-4 whitespace-pre-line">
                          {project.description}
                        </p>
                      )}

                      {project.techStack.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {project.techStack.map((tech) => (
                            <span
                              key={tech}
                              className="px-2 py-0.5 border border-rule bg-[#0A0B0F] font-mono text-[10px] text-offwhite/75"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-rule font-mono text-xs">
                      <div className="flex flex-wrap gap-2">
                        {project.repoUrl && (
                          <a
                            href={project.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <FolderGit2 className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                            Repo
                          </a>
                        )}
                        {project.demoUrl && (
                          <a
                            href={project.demoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <Globe className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                            Demo
                          </a>
                        )}
                        {project.videoUrl && (
                          <a
                            href={project.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <Video className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                            Video
                          </a>
                        )}
                        {project.deckUrl && (
                          <a
                            href={project.deckUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                            Slides
                          </a>
                        )}
                      </div>

                      {data.votingOpen ? (
                        <button
                          type="button"
                          disabled={Boolean(votingId)}
                          onClick={() => handleVoteClick(project.id)}
                          aria-pressed={votedSubmissionId === project.id}
                          className={`px-3 py-1.5 border inline-flex items-center gap-1.5 font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60 ${
                            votedSubmissionId === project.id
                              ? 'border-signal bg-signal text-[#0A0B0F]'
                              : 'border-signal/50 bg-signal/10 text-signal hover:bg-signal/20'
                          }`}
                        >
                          {votingId === project.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                votedSubmissionId === project.id ? 'fill-current' : ''
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{votedSubmissionId === project.id ? 'Voted' : 'Vote'}</span>
                          <span className="tabular-nums">({project.voteCount ?? 0})</span>
                        </button>
                      ) : (
                        <span className="px-2.5 py-1.5 border border-rule bg-[#0A0B0F] text-offwhite/75 inline-flex items-center gap-1.5 tabular-nums">
                          <Heart className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                          <span>{project.voteCount ?? 0}</span>
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showSignInModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vote-signin-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md border border-rule bg-[#12141C] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-widest text-signal">
                  People&apos;s Choice Award
                </p>
                <h2 id="vote-signin-title" className="font-display text-xl font-bold text-offwhite">
                  Sign In with Google to Vote
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSignInModal(false);
                  setPendingVoteId(null);
                }}
                aria-label="Close sign in dialog"
                className="p-1.5 border border-rule text-offwhite/70 hover:text-offwhite cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="font-mono text-xs text-offwhite/75 leading-relaxed">
              Sign in with a verified Google account to cast your People&apos;s Choice vote. Each
              participant gets 1 vote and can switch it while voting is open.
            </p>
            <GoogleSignInButton
              onSuccess={handleGoogleSuccess}
              onError={(msg) => toast.error(msg)}
              label="CONTINUE WITH GOOGLE TO VOTE"
              callbackURL="/projects"
            />
          </div>
        </div>
      )}
    </main>
  );
}
