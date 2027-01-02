'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  FolderGit2,
  Globe,
  Loader2,
  LogOut,
  QrCode,
  Save,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { parseScannedTeamQr } from '@/lib/qrParse';
import { fetchWithTimeout } from '@/lib/fetchSafe';
import type { JudgingConfig, JudgingCriterion } from '@/db/schema';

const CheckinScanner = dynamic(() => import('@/components/shared/CheckinScanner'), {
  ssr: false,
  loading: () => (
    <div className="h-64 rounded-2xl border border-white/10 bg-[#12141C] flex items-center justify-center font-mono text-xs text-muted">
      Loading camera scanner...
    </div>
  ),
});

interface JudgeTeamItem {
  teamRecordId: string;
  teamId: string;
  teamName: string;
  track: string;
  submission: {
    projectTitle: string;
    tagline: string;
    description: string;
    repoUrl: string;
    demoUrl: string;
    videoUrl: string;
    deckUrl: string;
    techStack: string[];
    isFinal: boolean;
  } | null;
  myScore: {
    criteriaScores: Record<string, number>;
    weightedTotal: number;
    remarks: string;
    isConflictOfInterest: boolean;
    updatedAt: string;
  } | null;
}

interface WorkspaceResponse {
  authenticated: boolean;
  authMode?: 'judge' | 'organizer';
  eventName?: string;
  config?: JudgingConfig;
  judge?: {
    id: string;
    name: string;
    organization: string;
    assignedTracks: string[];
  };
  teams?: JudgeTeamItem[];
  ineligibleReasons?: Record<string, string>;
  totalEventTeams?: number;
  error?: string;
}

function JudgeWorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenParam = searchParams.get('token');
  const teamParam = searchParams.get('team');

  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceResponse | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'unscored' | 'scored'>('all');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const appliedTeamParamRef = useRef<string | null>(null);

  const [scoresMap, setScoresMap] = useState<Record<string, number>>({});
  const [remarks, setRemarks] = useState('');
  const [isConflict, setIsConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithTimeout('/api/judge/workspace', { cache: 'no-store' });
      const data: WorkspaceResponse = await res.json().catch(() => ({ authenticated: false }));
      if (!res.ok || !data.authenticated) {
        setWorkspace({ authenticated: false });
        router.replace('/judge/login');
        return;
      }
      setAuthError(null);
      setWorkspace(data);
      const requestedCode = teamParam?.trim().toUpperCase() || '';
      const shouldApplyDeepLink =
        Boolean(requestedCode) && appliedTeamParamRef.current !== requestedCode;
      const deepLinked = shouldApplyDeepLink
        ? data.teams?.find((t) => t.teamId.toUpperCase() === requestedCode)
        : null;
      if (shouldApplyDeepLink) {
        appliedTeamParamRef.current = requestedCode;
        if (!deepLinked) {
          const reason = data.ineligibleReasons?.[requestedCode];
          setScanNotice(
            reason
              ? `Team ${requestedCode}: ${reason}`
              : `Team "${requestedCode}" was not found in this active hackathon edition.`
          );
        }
      }
      const firstTeam = deepLinked?.teamRecordId || data.teams?.[0]?.teamRecordId || '';
      setSelectedTeamId((prev) =>
        deepLinked
          ? deepLinked.teamRecordId
          : prev && data.teams?.some((t) => t.teamRecordId === prev)
            ? prev
            : firstTeam
      );
    } catch {
      toast.error('Failed to load judging workspace');
    } finally {
      setLoading(false);
    }
  }, [router, teamParam]);

  const exchangeToken = useCallback(
    async (rawToken: string) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/judge/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: rawToken.trim() }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAuthError(json.error || 'Invalid judge invite link');
          setWorkspace({ authenticated: false });
          setLoading(false);
          return;
        }
        router.replace(teamParam ? `/judge?team=${encodeURIComponent(teamParam)}` : '/judge');
      } catch {
        setAuthError('Network error while authenticating');
        setLoading(false);
      }
    },
    [router, teamParam]
  );

  useEffect(() => {
    if (tokenParam) {
      exchangeToken(tokenParam);
    } else {
      loadWorkspace();
    }
  }, [tokenParam, exchangeToken, loadWorkspace]);

  const teamsList = useMemo(() => workspace?.teams || [], [workspace?.teams]);
  const criteria: JudgingCriterion[] = useMemo(
    () => workspace?.config?.criteria || [],
    [workspace?.config?.criteria]
  );

  const filteredTeams = useMemo(() => {
    return teamsList.filter((t) => {
      if (filterMode === 'scored') return Boolean(t.myScore);
      if (filterMode === 'unscored') return !t.myScore;
      return true;
    });
  }, [teamsList, filterMode]);

  const selectedTeam = useMemo(
    () => teamsList.find((t) => t.teamRecordId === selectedTeamId) || null,
    [teamsList, selectedTeamId]
  );

  useEffect(() => {
    if (!selectedTeam) return;
    const nextScores: Record<string, number> = {};
    for (const c of criteria) {
      nextScores[c.id] = selectedTeam.myScore?.criteriaScores?.[c.id] ?? 0;
    }
    setScoresMap(nextScores);
    setRemarks(selectedTeam.myScore?.remarks || '');
    setIsConflict(Boolean(selectedTeam.myScore?.isConflictOfInterest));
  }, [selectedTeam, criteria]);

  const livePercent = useMemo(() => {
    if (isConflict || criteria.length === 0) return '0.00';
    let totalW = 0;
    let sum = 0;
    for (const c of criteria) {
      const v = Math.max(0, Math.min(c.maxScore, Number(scoresMap[c.id] ?? 0)));
      sum += (v / c.maxScore) * c.weight;
      totalW += c.weight;
    }
    return totalW > 0 ? ((sum / totalW) * 100).toFixed(2) : '0.00';
  }, [criteria, scoresMap, isConflict]);

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam) return;
    setSaving(true);
    try {
      const res = await fetchWithTimeout('/api/judge/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamRecordId: selectedTeam.teamRecordId,
          criteriaScores: scoresMap,
          remarks,
          isConflictOfInterest: isConflict,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to save score');
        return;
      }
      toast.success(`Saved score for ${selectedTeam.teamName}`);
      await loadWorkspace();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Network error while saving score');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/judge/auth', { method: 'DELETE' });
    router.replace('/judge/login');
  };

  const handleQrScan = useCallback(
    (decodedText: string) => {
      const { teamId } = parseScannedTeamQr(decodedText);
      if (!teamId) {
        toast.error('Unrecognized QR code');
        return;
      }
      const upperCode = teamId.toUpperCase();
      const match = teamsList.find((t) => t.teamId.toUpperCase() === upperCode);
      if (!match) {
        const exactReason = workspace?.ineligibleReasons?.[upperCode];
        const msg = exactReason
          ? `Team ${upperCode}: ${exactReason}`
          : `Team "${upperCode}" was not found in this active hackathon edition.`;
        setScanNotice(msg);
        toast.error(msg);
        setScannerOpen(false);
        return;
      }
      setScanNotice(null);
      setSelectedTeamId(match.teamRecordId);
      setFilterMode('all');
      setScannerOpen(false);
      toast.success(`Loaded ${match.teamName} (${match.teamId}) for scoring`);
    },
    [teamsList, workspace?.ineligibleReasons]
  );

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center font-mono text-xs gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-signal" />
        <span>Loading Judge Portal...</span>
      </main>
    );
  }

  if (!workspace?.authenticated) {
    return (
      <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center font-mono text-xs p-4">
        <div className="border border-rule bg-[#12141C] p-6 max-w-sm w-full text-center space-y-3">
          <p className="text-red-300">{authError || 'Redirecting to Judge Login...'}</p>
          <Link
            href="/judge/login"
            className="inline-flex items-center justify-center px-4 py-2 bg-signal text-[#0A0B0F] font-bold uppercase"
          >
            Go to Judge Login
          </Link>
        </div>
      </main>
    );
  }

  const scoredCount = teamsList.filter((t) => Boolean(t.myScore)).length;

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-6 sm:py-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="border-b border-rule pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              {workspace.eventName} {'//'} Judge Console
            </p>
            <h1 className="font-display text-2xl font-bold">
              Welcome, {workspace.judge?.name}
              {workspace.judge?.organization ? ` (${workspace.judge.organization})` : ''}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3.5 py-2 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              Scan Team QR
            </button>
            <span className="px-3 py-2 border border-rule bg-[#12141C]">
              Scored: <strong className="text-signal">{scoredCount}</strong> / {teamsList.length}
            </span>
            {workspace.authMode === 'organizer' ? (
              <Link
                href="/organizer"
                className="px-3 py-2 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Organizer Portal
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2 border border-rule bg-[#12141C] text-offwhite/80 hover:border-red-500/50 hover:text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            )}
          </div>
        </header>

        {scannerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Scan participant team QR code"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full border border-rule bg-[#12141C] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-signal">
                    Live Judging Scanner
                  </p>
                  <h2 className="font-display text-lg font-bold">Scan Team QR Pass</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(false)}
                  aria-label="Close QR scanner"
                  className="p-2 border border-rule text-offwhite/70 hover:text-offwhite cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <CheckinScanner onScan={handleQrScan} isActive={scannerOpen} />
              <p className="font-mono text-[11px] text-offwhite/60 text-center">
                Point your camera at the participant team QR pass to open their scorecard instantly.
              </p>
            </div>
          </div>
        )}

        {!workspace.config?.enabled && (
          <div className="border border-amber-500/40 bg-amber-500/10 p-4 flex items-center gap-3 font-mono text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Judging is currently paused by the organizers. You can inspect projects, and scoring will unlock when enabled.
            </span>
          </div>
        )}

        {scanNotice && (
          <div className="border border-red-500/40 bg-red-500/10 p-4 flex items-start justify-between gap-3 font-mono text-xs text-red-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
              <span>{scanNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setScanNotice(null)}
              aria-label="Dismiss notice"
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Team Queue */}
          <aside className="lg:col-span-4 border border-rule bg-[#12141C] p-4 space-y-3">
            <div className="flex gap-1.5 font-mono text-[11px]">
              {(['all', 'unscored', 'scored'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`flex-1 py-1.5 border uppercase cursor-pointer ${
                    filterMode === mode
                      ? 'border-signal bg-signal text-[#0A0B0F] font-bold'
                      : 'border-rule bg-[#0A0B0F] text-offwhite/70'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {filteredTeams.length === 0 ? (
              <div className="font-mono text-xs text-offwhite/65 py-6 px-2 text-center space-y-2">
                <p>No teams match this filter.</p>
                {teamsList.length === 0 && (workspace.totalEventTeams ?? 0) > 0 && (
                  <p className="text-[11px] text-amber-300/90 leading-relaxed">
                    {workspace.totalEventTeams} team(s) are registered, but filtered by active rules:
                    {workspace.config?.requireCheckedIn ? ' Require Checked-In (ON)' : ''}
                    {workspace.config?.requireSubmission ? ' | Require Final Submission (ON)' : ''}.
                    Adjust these toggles in /judging-admin if scoring without check-in or /submit.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
                {filteredTeams.map((t) => {
                  const active = t.teamRecordId === selectedTeamId;
                  return (
                    <button
                      key={t.teamRecordId}
                      type="button"
                      onClick={() => setSelectedTeamId(t.teamRecordId)}
                      className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                        active
                          ? 'border-signal bg-signal/10'
                          : 'border-rule bg-[#0A0B0F] hover:border-offwhite/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-signal font-bold">{t.teamId}</span>
                        {t.myScore ? (
                          <span className="text-emerald-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            {t.myScore.isConflictOfInterest
                              ? 'COI'
                              : `${(t.myScore.weightedTotal / 100).toFixed(1)}%`}
                          </span>
                        ) : (
                          <span className="text-offwhite/45">Pending</span>
                        )}
                      </div>
                      <p className="font-display font-bold text-sm text-offwhite truncate mt-1">
                        {t.submission?.projectTitle || t.teamName}
                      </p>
                      <p className="font-mono text-[11px] text-offwhite/60 truncate">
                        {t.teamName} | {t.track}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Active Scoring Panel */}
          <section className="lg:col-span-8">
            {!selectedTeam ? (
              <div className="border border-rule bg-[#12141C] p-10 text-center font-mono text-xs text-offwhite/65">
                Select a team from the queue to review their submission and score.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Project Card */}
                <div className="border border-rule bg-[#12141C] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
                    <div>
                      <p className="font-mono text-[11px] text-signal font-bold uppercase">
                        {selectedTeam.teamId} {'//'} {selectedTeam.track}
                      </p>
                      <h2 className="font-display text-2xl font-bold text-offwhite mt-1">
                        {selectedTeam.submission?.projectTitle || selectedTeam.teamName}
                      </h2>
                      <p className="font-mono text-xs text-offwhite/65">
                        Team: {selectedTeam.teamName}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <span className="text-[10px] uppercase text-offwhite/50 block">
                        Your Weighted Score
                      </span>
                      <span className="text-2xl font-bold text-signal">
                        {isConflict ? 'COI' : `${livePercent}%`}
                      </span>
                    </div>
                  </div>

                  {selectedTeam.submission ? (
                    <div className="space-y-3">
                      {selectedTeam.submission.tagline && (
                        <p className="font-mono text-xs text-offwhite/90 font-semibold">
                          {selectedTeam.submission.tagline}
                        </p>
                      )}
                      {selectedTeam.submission.description && (
                        <p className="text-xs text-offwhite/75 leading-relaxed whitespace-pre-line">
                          {selectedTeam.submission.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-xs">
                        {selectedTeam.submission.repoUrl && (
                          <a
                            href={selectedTeam.submission.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <FolderGit2 className="w-3.5 h-3.5 text-signal" /> Repo
                          </a>
                        )}
                        {selectedTeam.submission.demoUrl && (
                          <a
                            href={selectedTeam.submission.demoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <Globe className="w-3.5 h-3.5 text-signal" /> Live Demo
                          </a>
                        )}
                        {selectedTeam.submission.videoUrl && (
                          <a
                            href={selectedTeam.submission.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <Video className="w-3.5 h-3.5 text-signal" /> Video
                          </a>
                        )}
                        {selectedTeam.submission.deckUrl && (
                          <a
                            href={selectedTeam.submission.deckUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 border border-rule bg-[#0A0B0F] hover:border-signal inline-flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5 text-signal" /> Slides
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-offwhite/60">
                      This team has not submitted a project entry yet.
                    </p>
                  )}
                </div>

                {/* Rubric Form */}
                <form
                  onSubmit={handleSaveScore}
                  className="border border-rule bg-[#12141C] p-5 space-y-5"
                >
                  <label className="flex items-center gap-2.5 p-3 border border-rule bg-[#0A0B0F] font-mono text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isConflict}
                      onChange={(e) => setIsConflict(e.target.checked)}
                      className="accent-orange-500"
                    />
                    <span>
                      Skip due to Conflict of Interest (excludes this team from your averages)
                    </span>
                  </label>

                  {!isConflict && (
                    <div className="space-y-4">
                      {criteria.map((c) => {
                        const val = scoresMap[c.id] ?? 0;
                        return (
                          <div
                            key={c.id}
                            className="border border-rule bg-[#0A0B0F] p-4 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-display font-bold text-sm text-offwhite">
                                  {c.label}
                                </p>
                                {c.description && (
                                  <p className="font-mono text-[11px] text-offwhite/60">
                                    {c.description}
                                  </p>
                                )}
                              </div>
                              <div className="text-right font-mono shrink-0">
                                <span className="text-base font-bold text-signal">
                                  {val} / {c.maxScore}
                                </span>
                                <span className="block text-[10px] text-offwhite/50">
                                  Weight {c.weight}
                                </span>
                              </div>
                            </div>

                            <input
                              type="range"
                              min={0}
                              max={c.maxScore}
                              step={0.5}
                              value={val}
                              onChange={(e) =>
                                setScoresMap((prev) => ({
                                  ...prev,
                                  [c.id]: Number(e.target.value),
                                }))
                              }
                              aria-label={c.label}
                              className="w-full accent-orange-500 cursor-pointer"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="judge-remarks"
                      className="block font-mono text-xs text-offwhite/75 mb-1.5"
                    >
                      Private Jury Notes / Feedback (Optional)
                    </label>
                    <textarea
                      id="judge-remarks"
                      rows={3}
                      maxLength={1500}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Strengths, technical risks, or standout demo moments..."
                      className="w-full px-3.5 py-2.5 bg-[#0A0B0F] border border-rule text-offwhite font-mono text-xs focus:outline-none focus:border-signal"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving || !workspace.config?.enabled}
                    className="min-h-[44px] px-6 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {selectedTeam.myScore ? 'Update Score' : 'Submit Score'}
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function JudgePortalPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center font-mono text-xs">
          Loading Judge Portal...
        </main>
      }
    >
      <JudgeWorkspaceContent />
    </Suspense>
  );
}
