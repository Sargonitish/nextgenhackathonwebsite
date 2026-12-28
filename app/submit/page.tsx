'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FileText,
  FolderGit2,
  Globe,
  Loader2,
  Lock,
  Plus,
  Save,
  Send,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import type { SubmissionConfig } from '@/db/schema';

interface SubmissionStateResponse {
  eventName: string;
  config: SubmissionConfig;
  availability: 'open' | 'not_open_yet' | 'deadline_passed' | 'disabled';
  viewer: {
    signedIn: boolean;
    emailVerified: boolean;
    email?: string;
    hasTeam: boolean;
  };
  team: {
    id: string;
    teamId: string;
    teamName: string;
    track: string;
    paymentStatus: string;
    checkedIn: boolean;
  } | null;
  submission: {
    id: string;
    projectTitle: string;
    tagline: string;
    description: string;
    repoUrl: string;
    demoUrl: string;
    videoUrl: string;
    deckUrl: string;
    techStack: string[];
    isFinal: boolean;
    submittedAt: string | null;
    updatedAt: string;
  } | null;
}

export default function ProjectSubmitPage() {
  const { user, loading: authLoading, login } = useStudentAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [data, setData] = useState<SubmissionStateResponse | null>(null);

  const [projectTitle, setProjectTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [deckUrl, setDeckUrl] = useState('');
  const [techStack, setTechStack] = useState<string[]>([]);
  const [stackInput, setStackInput] = useState('');

  const loadState = useCallback(async (token?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/public/submission', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          (typeof json?.error === 'string' && json.error) ||
          `Failed to load submission status (HTTP ${res.status})`;
        setLoadError(msg);
        toast.error(msg);
        return;
      }
      setData(json as SubmissionStateResponse);
      if (json.submission) {
        setProjectTitle(json.submission.projectTitle || '');
        setTagline(json.submission.tagline || '');
        setDescription(json.submission.description || '');
        setRepoUrl(json.submission.repoUrl || '');
        setDemoUrl(json.submission.demoUrl || '');
        setVideoUrl(json.submission.videoUrl || '');
        setDeckUrl(json.submission.deckUrl || '');
        setTechStack(Array.isArray(json.submission.techStack) ? json.submission.techStack : []);
      }
    } catch {
      const msg = 'Failed to load submission status. Please check your connection and try again.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      loadState(user?.token);
    }
  }, [authLoading, user?.token, user?.email, loadState]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    await login(gUser);
    await loadState(gUser.token);
  };

  const addTechTag = () => {
    const clean = stackInput.trim();
    if (!clean) return;
    if (techStack.length >= 12) {
      toast.error('At most 12 technologies are allowed.');
      return;
    }
    if (!techStack.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTechStack((prev) => [...prev, clean.slice(0, 40)]);
    }
    setStackInput('');
  };

  const removeTechTag = (tag: string) => {
    setTechStack((prev) => prev.filter((t) => t !== tag));
  };

  const handleSubmit = async (isFinal: boolean) => {
    if (!projectTitle.trim() || projectTitle.trim().length < 3) {
      toast.error('Project title must be at least 3 characters.');
      return;
    }
    setSaving(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const res = await fetch('/api/public/submission', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          projectTitle: projectTitle.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          repoUrl: repoUrl.trim(),
          demoUrl: demoUrl.trim(),
          videoUrl: videoUrl.trim(),
          deckUrl: deckUrl.trim(),
          techStack,
          isFinal,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not save submission');
        return;
      }

      toast.success(json.message || (isFinal ? 'Project finalized!' : 'Draft saved!'));
      await loadState(user?.token);
    } catch {
      toast.error('Network error while saving submission');
    } finally {
      setSaving(false);
    }
  };

  const team = data?.team;
  const config = data?.config;
  const availability = data?.availability ?? 'disabled';
  const isLockedFinal = Boolean(data?.submission?.isFinal && !config?.allowEditsAfterFinal);
  const paymentCleared =
    team?.paymentStatus === 'free' || team?.paymentStatus === 'verified';
  const checkinCleared = !config?.requireCheckedIn || Boolean(team?.checkedIn);
  const canEdit =
    availability === 'open' &&
    Boolean(data?.viewer?.signedIn) &&
    Boolean(data?.viewer?.emailVerified) &&
    Boolean(team) &&
    paymentCleared &&
    checkinCleared &&
    !isLockedFinal;

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-5">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {data?.eventName || 'HackX 2026'} {'//'} Build Submission
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Submit Your Project
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/projects"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Showcase
            </Link>
            <Link
              href="/me"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              My Hub
            </Link>
          </div>
        </header>

        {authLoading || loading ? (
          <div className="border border-rule bg-[#12141C] p-10 flex items-center justify-center gap-3 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
            <span>Loading submission workspace...</span>
          </div>
        ) : loadError ? (
          <section
            role="alert"
            className="border border-red-500/40 bg-red-500/10 p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-center gap-2 font-display text-lg font-bold text-red-300">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Could Not Load Submission Workspace</span>
            </div>
            <p className="font-mono text-xs text-offwhite/80 leading-relaxed">{loadError}</p>
            <button
              type="button"
              onClick={() => loadState(user?.token)}
              className="min-h-[42px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              Retry
            </button>
          </section>
        ) : availability !== 'open' ? (
          <section className="border border-rule bg-[#12141C] p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto border border-signal/40 bg-signal/10 flex items-center justify-center text-signal">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-bold">
              {availability === 'not_open_yet'
                ? 'Submissions Open Soon'
                : availability === 'deadline_passed'
                  ? 'Submission Window Closed'
                  : 'Project Submissions Disabled'}
            </h2>
            <p className="font-mono text-xs text-offwhite/70 max-w-md mx-auto">
              {availability === 'not_open_yet' && config?.openAt
                ? `Project submissions open at ${new Date(config.openAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.`
                : availability === 'deadline_passed'
                  ? 'The deadline has passed. If your team submitted a project, judges can review it directly.'
                  : 'The organizing team has not opened project submissions for this edition yet.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/me"
                className="min-h-[42px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center"
              >
                Back to Participant Hub
              </Link>
              <Link
                href="/projects"
                className="min-h-[42px] px-4 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center"
              >
                View Project Showcase
              </Link>
            </div>
          </section>
        ) : !data?.viewer?.signedIn ? (
          <section className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl font-bold">Sign in with Google</h2>
            <p className="font-mono text-xs text-offwhite/70">
              Sign in with the Google account registered on your team roster to draft or submit your project.
            </p>
            <GoogleSignInButton onSuccess={handleGoogleSuccess} label="Continue with Google" />
          </section>
        ) : !team ? (
          <section className="border border-amber-500/40 bg-amber-500/10 p-6 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-amber-300">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              <span>No Registered Team Found</span>
            </div>
            <p className="font-mono text-xs text-offwhite/80">
              {data.viewer.email} is not on any team roster for {data.eventName}. Register a team or sign in with your team email.
            </p>
            <Link
              href="/register"
              className="min-h-[40px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center"
            >
              Go to Registration
            </Link>
          </section>
        ) : !paymentCleared || !checkinCleared ? (
          <section className="border border-amber-500/40 bg-amber-500/10 p-6 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-amber-300">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              <span>Team Eligibility Pending</span>
            </div>
            <p className="font-mono text-xs text-offwhite/80">
              {!paymentCleared
                ? `Your team (${team.teamId}) payment status is "${team.paymentStatus}". Payment must be verified before submitting.`
                : `Your team (${team.teamId}) has not completed desk QR check-in yet. Visit the check-in desk first.`}
            </p>
            <Link
              href="/me"
              className="min-h-[40px] px-4 border border-rule bg-[#12141C] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center"
            >
              Open Participant Hub
            </Link>
          </section>
        ) : (
          <div className="space-y-5">
            {/* Team Status Bar */}
            <div className="border border-rule bg-[#12141C] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase text-offwhite/55">
                  Submitting For Team
                </p>
                <p className="font-display font-bold text-base">
                  {team.teamName}{' '}
                  <span className="font-mono text-xs text-signal">({team.teamId})</span>
                </p>
                <p className="font-mono text-[11px] text-offwhite/65">Track: {team.track}</p>
              </div>
              <div className="text-right font-mono text-xs space-y-1">
                {data.submission?.isFinal ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    FINALIZED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-amber-500/40 bg-amber-500/10 text-amber-300 font-bold">
                    DRAFT
                  </span>
                )}
                {config?.deadline && (
                  <p className="text-[11px] text-offwhite/60">
                    Due:{' '}
                    {new Date(config.deadline).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })}{' '}
                    IST
                  </p>
                )}
              </div>
            </div>

            {isLockedFinal && (
              <div className="border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-start gap-3 font-mono text-xs text-emerald-200">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Your submission is finalized and locked for judging. Contact an organizer if you need to unlock edits.
                </span>
              </div>
            )}

            {/* Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit(false);
              }}
              className="border border-rule bg-[#12141C] p-6 space-y-5"
            >
              <div>
                <label htmlFor="project-title" className="block font-mono text-xs text-offwhite/80 mb-1.5">
                  Project Title <span className="text-red-400">*</span>
                </label>
                <input
                  id="project-title"
                  type="text"
                  required
                  maxLength={140}
                  disabled={!canEdit}
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="Autonomous Grid Sentinel"
                  className="w-full px-3.5 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-sm focus:outline-none focus:border-signal disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="project-tagline" className="block font-mono text-xs text-offwhite/80 mb-1.5">
                  One-Line Pitch / Tagline
                </label>
                <input
                  id="project-tagline"
                  type="text"
                  maxLength={220}
                  disabled={!canEdit}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Real-time campus microgrid anomaly detector in 12ms."
                  className="w-full px-3.5 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="project-description" className="block font-mono text-xs text-offwhite/80 mb-1.5">
                  Problem, Architecture &amp; What You Built
                </label>
                <textarea
                  id="project-description"
                  rows={5}
                  maxLength={4000}
                  disabled={!canEdit}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the problem you solved, how your architecture works, and what you completed during the sprint."
                  className="w-full px-3.5 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="repo-url" className="font-mono text-xs text-offwhite/80 mb-1.5 flex items-center gap-1.5">
                    <FolderGit2 className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                    GitHub / Git Repo URL
                  </label>
                  <input
                    id="repo-url"
                    type="url"
                    maxLength={500}
                    disabled={!canEdit}
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/team/project"
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="demo-url" className="font-mono text-xs text-offwhite/80 mb-1.5 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                    Live Demo URL
                  </label>
                  <input
                    id="demo-url"
                    type="url"
                    maxLength={500}
                    disabled={!canEdit}
                    value={demoUrl}
                    onChange={(e) => setDemoUrl(e.target.value)}
                    placeholder="https://your-demo.vercel.app"
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="video-url" className="font-mono text-xs text-offwhite/80 mb-1.5 flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                    Demo Video URL
                  </label>
                  <input
                    id="video-url"
                    type="url"
                    maxLength={500}
                    disabled={!canEdit}
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://youtu.be/..."
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                  />
                </div>

                <div>
                  <label htmlFor="deck-url" className="font-mono text-xs text-offwhite/80 mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                    Pitch Deck / Slides URL
                  </label>
                  <input
                    id="deck-url"
                    type="url"
                    maxLength={500}
                    disabled={!canEdit}
                    value={deckUrl}
                    onChange={(e) => setDeckUrl(e.target.value)}
                    placeholder="https://docs.google.com/presentation/..."
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Tech Stack Tags */}
              <div className="space-y-2">
                <label htmlFor="tech-stack-input" className="font-mono text-xs text-offwhite/80 flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                  Tech Stack (up to 12)
                </label>
                {canEdit && (
                  <div className="flex gap-2">
                    <input
                      id="tech-stack-input"
                      type="text"
                      maxLength={40}
                      value={stackInput}
                      onChange={(e) => setStackInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTechTag();
                        }
                      }}
                      placeholder="Next.js, PyTorch, ESP32..."
                      className="flex-1 px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal"
                    />
                    <button
                      type="button"
                      onClick={addTechTag}
                      className="px-3.5 py-2 border border-rule bg-[#161923] text-offwhite hover:border-signal font-mono text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add
                    </button>
                  </div>
                )}
                {techStack.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {techStack.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-rule bg-[#0A0B0F] font-mono text-[11px] text-offwhite/90"
                      >
                        {tag}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => removeTechTag(tag)}
                            aria-label={`Remove ${tag}`}
                            className="text-offwhite/50 hover:text-red-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-rule">
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] px-5 border border-rule bg-[#161923] text-offwhite hover:border-signal font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="w-4 h-4" aria-hidden="true" />
                    )}
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSubmit(true)}
                    className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] hover:opacity-90 font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    Finalize &amp; Submit for Judging
                  </button>
                </div>
              )}
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
