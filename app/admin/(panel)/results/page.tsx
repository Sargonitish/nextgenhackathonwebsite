'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Trophy,
  Medal,
  Save,
  RefreshCw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  AlertCircle,
  Eye,
  EyeOff,
  Award,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import type { EventResultEntry } from '@/db/schema';
import SelectDropdown from '@/components/shared/SelectDropdown';

interface EditableResultEntry extends EventResultEntry {
  _localKey: string;
}

function makeLocalKey() {
  return `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toEditableEntry(entry: EventResultEntry): EditableResultEntry {
  return {
    _localKey: makeLocalKey(),
    rank: entry.rank || '',
    award: entry.award || '',
    teamName: entry.teamName || '',
    projectTitle: entry.projectTitle || '',
    track: entry.track || '',
    college: entry.college || '',
    prize: entry.prize || '',
  };
}

interface DispatchCertSummary {
  syncedCount: number;
  totalIssued: number;
  matchedWinnerTeams: number;
  unmatchedWinners: string[];
  taggedWinners: number;
  emailSummary: {
    processed: number;
    sent: number;
    failed: number;
    remaining: number;
  } | null;
}

export default function AdminResultsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importingJudges, setImportingJudges] = useState(false);
  const [dispatchingCerts, setDispatchingCerts] = useState(false);
  const [lastDispatchSummary, setLastDispatchSummary] =
    useState<DispatchCertSummary | null>(null);
  const [eventData, setEventData] = useState<any>(null);
  const [eventTracks, setEventTracks] = useState<string[]>([]);

  const [published, setPublished] = useState(false);
  const [heading, setHeading] = useState('Final Results & Leaderboard');
  const [note, setNote] = useState('');
  const [entries, setEntries] = useState<EditableResultEntry[]>([]);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const url = eventId
        ? `/api/admin/events/${eventId}?fields=name,slug,isActive,content,tracks`
        : '/api/admin/events?fields=name,slug,isActive,content,tracks';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load event results');
      }

      const target =
        data.event ||
        (data.events
          ? data.events.find((e: any) => e.isActive) || data.events[0]
          : null);
      if (!target) {
        throw new Error('No hackathon edition found');
      }

      setEventData(target);
      const trackTitles = Array.isArray(target.tracks)
        ? target.tracks
            .map((t: { title?: string }) => (t?.title || '').trim())
            .filter(Boolean)
        : [];
      setEventTracks(trackTitles);

      const results = target.content?.results;
      setPublished(Boolean(results?.published));
      setHeading(results?.heading || 'Final Results & Leaderboard');
      setNote(results?.note || '');
      setEntries(
        Array.isArray(results?.entries)
          ? results.entries.map((entry: EventResultEntry) => toEditableEntry(entry))
          : []
      );
    } catch (err: any) {
      const message = err?.message || 'Failed to load results configuration';
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const handleAddEntry = () => {
    const nextPos = entries.length + 1;
    const defaultRank =
      nextPos === 1
        ? '1st Place'
        : nextPos === 2
        ? '2nd Place'
        : nextPos === 3
        ? '3rd Place'
        : `Rank #${nextPos}`;

    setEntries((prev) => [
      ...prev,
      {
        _localKey: makeLocalKey(),
        rank: defaultRank,
        award: nextPos === 1 ? 'Grand Winner' : 'Track Winner',
        teamName: '',
        projectTitle: '',
        track: '',
        college: '',
        prize: '',
      },
    ]);
  };

  const handleUpdateEntry = (
    index: number,
    field: keyof EventResultEntry,
    value: string
  ) => {
    setEntries((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleMoveEntry = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= entries.length) return;
    setEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveEntry = (index: number) => {
    setEntries((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleImportFromJudgeScores = async () => {
    const idToQuery = eventId || eventData?._id;
    setImportingJudges(true);
    try {
      const q = idToQuery ? `?event=${encodeURIComponent(idToQuery)}` : '';
      const res = await fetch(`/api/admin/judging/rankings${q}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to compute judge rankings');
        return;
      }
      const imported: EventResultEntry[] = Array.isArray(json.resultEntries)
        ? json.resultEntries
        : [];
      if (imported.length === 0) {
        toast.error('No judge scores recorded yet for this edition.');
        return;
      }
      setEntries(imported.map((entry) => toEditableEntry(entry)));
      toast.success(
        `Imported ${imported.length} ranked team(s) from judge scores. Review and click Save Results.`
      );
    } catch {
      toast.error('Network error while importing judge rankings');
    } finally {
      setImportingJudges(false);
    }
  };

  const handleDispatchWinnerCertificates = async (sendEmails: boolean) => {
    const idToDispatch = eventId || eventData?._id;
    if (!idToDispatch) {
      toast.error('No event edition selected');
      return;
    }

    setDispatchingCerts(true);
    try {
      const res = await fetch('/api/admin/results/dispatch-certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: idToDispatch,
          sendEmails,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to sync and dispatch winner certificates');
        return;
      }

      const summary: DispatchCertSummary = {
        syncedCount: Number(json.syncedCount || 0),
        totalIssued: Number(json.totalIssued || 0),
        matchedWinnerTeams: Number(json.matchedWinnerTeams || 0),
        unmatchedWinners: Array.isArray(json.unmatchedWinners)
          ? json.unmatchedWinners
          : [],
        taggedWinners: Number(json.taggedWinners || 0),
        emailSummary: json.emailSummary || null,
      };
      setLastDispatchSummary(summary);

      const parts = [
        `Synced ${summary.syncedCount} new`,
        `tagged ${summary.taggedWinners} winner cert(s)`,
      ];
      if (summary.emailSummary) {
        parts.push(
          `emailed ${summary.emailSummary.sent}/${summary.emailSummary.processed} (${summary.emailSummary.remaining} remaining)`
        );
      }
      toast.success(parts.join(', ') + '.');
    } catch {
      toast.error('Network error while dispatching winner certificates');
    } finally {
      setDispatchingCerts(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const idToUpdate = eventId || eventData?._id;
    if (!idToUpdate) {
      toast.error('No event edition selected');
      return;
    }

    const trimmedHeading = heading.trim();
    if (!trimmedHeading) {
      toast.error('Results heading is required');
      return;
    }
    if (trimmedHeading.length > 160) {
      toast.error('Results heading must be 160 characters or fewer');
      return;
    }
    if (note.trim().length > 1000) {
      toast.error('Announcement note must be 1000 characters or fewer');
      return;
    }
    if (entries.length > 100) {
      toast.error('At most 100 result entries are allowed');
      return;
    }

    const cleanedEntries: EventResultEntry[] = [];
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      const rank = item.rank.trim();
      const award = item.award.trim();
      const teamName = item.teamName.trim();
      if (!rank || !award || !teamName) {
        toast.error(
          `Entry #${i + 1} requires Rank, Award Title, and Team Name.`
        );
        return;
      }
      cleanedEntries.push({
        rank,
        award,
        teamName,
        ...(item.projectTitle?.trim() ? { projectTitle: item.projectTitle.trim() } : {}),
        ...(item.track?.trim() ? { track: item.track.trim() } : {}),
        ...(item.college?.trim() ? { college: item.college.trim() } : {}),
        ...(item.prize?.trim() ? { prize: item.prize.trim() } : {}),
      });
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${idToUpdate}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'results',
          data: {
            published,
            heading: trimmedHeading,
            ...(note.trim() ? { note: note.trim() } : {}),
            entries: cleanedEntries,
          },
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to save results');
        return;
      }

      if (json.event) {
        setEventData(json.event);
        const savedResults = json.event.content?.results;
        if (savedResults) {
          setPublished(Boolean(savedResults.published));
          setHeading(savedResults.heading || 'Final Results & Leaderboard');
          setNote(savedResults.note || '');
          setEntries(
            Array.isArray(savedResults.entries)
              ? savedResults.entries.map((entry: EventResultEntry) => toEditableEntry(entry))
              : []
          );
        }
      }

      toast.success(
        published
          ? 'Results saved and published live to /results'
          : 'Results saved as draft'
      );
    } catch {
      toast.error('Network error while saving results');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading Results Studio...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto p-6 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 font-mono text-xs space-y-4">
        <div className="flex items-center gap-2 text-red-300 font-bold text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>Unable to Load Results Studio</span>
        </div>
        <p>{loadError}</p>
        <button
          type="button"
          onClick={loadEvent}
          className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold inline-flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-6xl mx-auto font-mono text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            Results &amp; Leaderboard Studio
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Manage official winners, track awards, and publish standings to the public leaderboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/results"
            target="_blank"
            className="px-3.5 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 font-bold inline-flex items-center gap-1.5 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview /results
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary hover:opacity-90 text-black font-bold inline-flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-40"
          >
            {saving ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? 'Saving...' : 'Save Results'}
          </button>
        </div>
      </div>

      {/* Publication & Header Settings */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-black/40">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">
                Public Leaderboard Visibility
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                  published
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-neutral-800 text-neutral-300 border-white/10'
                }`}
              >
                {published ? 'Published Live' : 'Draft Only'}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              {published
                ? 'Entries below are visible to participants and judges on /results (requires at least 1 entry).'
                : 'Public visitors on /results see the pending-results notice until published.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={published}
            onClick={() => setPublished((prev) => !prev)}
            className={`px-4 py-2 rounded-lg border font-bold inline-flex items-center gap-2 transition-colors shrink-0 ${
              published
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-white/15 bg-white/5 text-neutral-300 hover:text-white'
            }`}
          >
            {published ? (
              <>
                <Eye className="w-4 h-4" />
                Published
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4" />
                Unpublished Draft
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="results-heading" className="block text-neutral-400 mb-1">
              Leaderboard Heading
            </label>
            <input
              id="results-heading"
              type="text"
              required
              maxLength={160}
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              placeholder="Final Results & Leaderboard"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="results-note" className="block text-neutral-400 mb-1">
              Jury / Closing Note (Optional)
            </label>
            <input
              id="results-note"
              type="text"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Verified by the jury panel during closing ceremony."
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* Winner Certificate Dispatch Card (shown when results are published) */}
      {published && (
        <div className="p-5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                <h2 className="text-sm font-bold text-white">
                  Sync &amp; Send Winner Certificates
                </h2>
              </div>
              <p className="text-[11px] text-neutral-300 max-w-2xl">
                Sync eligible participant certificates, stamp official award labels on winning teams from your saved results, and send the first batch of certificate emails. Save any entry edits above before dispatching.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDispatchWinnerCertificates(true)}
                disabled={dispatchingCerts || entries.length === 0}
                className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-black font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-40"
              >
                {dispatchingCerts ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {dispatchingCerts
                  ? 'Dispatching...'
                  : 'Sync & Send Winner Certificates'}
              </button>
              <button
                type="button"
                onClick={() => handleDispatchWinnerCertificates(false)}
                disabled={dispatchingCerts || entries.length === 0}
                className="px-3.5 py-2 rounded-lg border border-white/15 bg-black/40 hover:bg-white/10 text-neutral-200 font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
              >
                Sync &amp; Tag Only
              </button>
              <Link
                href={
                  eventId
                    ? `/certificates-admin?event=${encodeURIComponent(eventId)}`
                    : '/certificates-admin'
                }
                className="px-3.5 py-2 rounded-lg border border-emerald-500/30 bg-black/40 hover:bg-emerald-500/15 text-emerald-200 font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Monitor in /certificates-admin
              </Link>
            </div>
          </div>

          {lastDispatchSummary && (
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 flex flex-wrap items-center justify-between gap-3 text-[11px]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-neutral-200">
                <span>
                  Synced new: <strong className="text-white">{lastDispatchSummary.syncedCount}</strong>
                </span>
                <span>
                  Total issued: <strong className="text-white">{lastDispatchSummary.totalIssued}</strong>
                </span>
                <span>
                  Tagged winner certs:{' '}
                  <strong className="text-emerald-300">
                    {lastDispatchSummary.taggedWinners}
                  </strong>
                </span>
                {lastDispatchSummary.emailSummary && (
                  <span>
                    Emails sent:{' '}
                    <strong className="text-emerald-300">
                      {lastDispatchSummary.emailSummary.sent}
                    </strong>
                    {lastDispatchSummary.emailSummary.failed > 0
                      ? ` (${lastDispatchSummary.emailSummary.failed} failed)`
                      : ''}
                    {`, ${lastDispatchSummary.emailSummary.remaining} remaining`}
                  </span>
                )}
              </div>
              {lastDispatchSummary.unmatchedWinners.length > 0 && (
                <span className="text-amber-300">
                  Unmatched team names: {lastDispatchSummary.unmatchedWinners.join(', ')}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Leaderboard Entries Editor */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Medal className="w-4 h-4 text-primary" />
              Award Entries ({entries.length})
            </h2>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Add winning teams, reorder standings top-to-bottom, and save to update /results.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportFromJudgeScores}
              disabled={importingJudges}
              className="px-3.5 py-2 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${importingJudges ? 'animate-spin' : ''}`} />
              {importingJudges ? 'Computing...' : 'Import Judge Scores'}
            </button>
            <button
              type="button"
              onClick={handleAddEntry}
              disabled={entries.length >= 100}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              Add Winner Entry
            </button>
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="p-10 text-center rounded-xl border border-dashed border-white/15 bg-black/20 space-y-3">
            <Trophy className="w-8 h-8 text-neutral-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-neutral-200">No result entries yet</p>
              <p className="text-[11px] text-neutral-400 max-w-md mx-auto">
                Add your Grand Winners, Track Winners, or Special Mentions to populate the official leaderboard.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddEntry}
              className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add First Entry
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {entries.map((entry, idx) => (
              <div
                key={entry._localKey}
                className="p-4 rounded-xl border border-white/10 bg-black/35 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-primary/15 border border-primary/30 text-primary font-bold text-[11px]">
                      #{idx + 1}
                    </span>
                    <span className="text-white font-bold">
                      {entry.teamName.trim() || 'Untitled Entry'}
                    </span>
                    {entry.rank.trim() && (
                      <span className="text-neutral-400">({entry.rank.trim()})</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveEntry(idx, -1)}
                      disabled={idx === 0}
                      title="Move up"
                      aria-label={`Move entry ${idx + 1} up`}
                      className="p-1.5 rounded border border-white/10 text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveEntry(idx, 1)}
                      disabled={idx === entries.length - 1}
                      title="Move down"
                      aria-label={`Move entry ${idx + 1} down`}
                      className="p-1.5 rounded border border-white/10 text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveEntry(idx)}
                      title="Remove entry"
                      aria-label={`Remove entry ${idx + 1}`}
                      className="p-1.5 rounded border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-neutral-400 mb-1">
                      Rank <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={entry.rank}
                      onChange={(e) => handleUpdateEntry(idx, 'rank', e.target.value)}
                      placeholder="1st Place"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      Award Title <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={entry.award}
                      onChange={(e) => handleUpdateEntry(idx, 'award', e.target.value)}
                      placeholder="Grand Winner"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">
                      Team Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={entry.teamName}
                      onChange={(e) => handleUpdateEntry(idx, 'teamName', e.target.value)}
                      placeholder="Team Quantum"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">Project Title</label>
                    <input
                      type="text"
                      maxLength={160}
                      value={entry.projectTitle || ''}
                      onChange={(e) =>
                        handleUpdateEntry(idx, 'projectTitle', e.target.value)
                      }
                      placeholder="Autonomous Grid Agent"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">Track</label>
                    {eventTracks.length > 0 ? (
                      <div className="space-y-1.5">
                        <SelectDropdown
                          ariaLabel={`Select track for entry ${idx + 1}`}
                          variant="admin"
                          value={
                            eventTracks.includes(entry.track || '')
                              ? entry.track || ''
                              : '__custom__'
                          }
                          onChange={(val) => {
                            if (val === '__custom__') {
                              handleUpdateEntry(idx, 'track', '');
                            } else {
                              handleUpdateEntry(idx, 'track', val);
                            }
                          }}
                          options={[
                            { value: '__custom__', label: 'Custom / All Tracks' },
                            ...eventTracks.map((t) => ({ value: t, label: t })),
                          ]}
                        />
                        {!eventTracks.includes(entry.track || '') && (
                          <input
                            type="text"
                            maxLength={120}
                            value={entry.track || ''}
                            onChange={(e) => handleUpdateEntry(idx, 'track', e.target.value)}
                            placeholder="Optional track label"
                            className="w-full px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                          />
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        maxLength={120}
                        value={entry.track || ''}
                        onChange={(e) => handleUpdateEntry(idx, 'track', e.target.value)}
                        placeholder="AI & Autonomous Systems"
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-neutral-400 mb-1">College / Institution</label>
                    <input
                      type="text"
                      maxLength={160}
                      value={entry.college || ''}
                      onChange={(e) => handleUpdateEntry(idx, 'college', e.target.value)}
                      placeholder="TEC Engineering College"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-neutral-400 mb-1">Prize / Recognition</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={entry.prize || ''}
                      onChange={(e) => handleUpdateEntry(idx, 'prize', e.target.value)}
                      placeholder="INR 50,000 + Fast-Track Incubation"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}
