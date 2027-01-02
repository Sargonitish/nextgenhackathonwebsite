'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Download,
  ExternalLink,
  FolderGit2,
  Globe,
  Lock,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { parseIstDatetimeLocal, toIstDatetimeLocalValue } from '@/lib/istTime';
import type { SubmissionConfig } from '@/db/schema';

interface AdminSubmissionRow {
  id: string;
  teamRecordId: string;
  teamId: string;
  teamName: string;
  track: string;
  projectTitle: string;
  tagline: string;
  repoUrl: string;
  demoUrl: string;
  videoUrl: string;
  deckUrl: string;
  techStack: string[];
  submittedByEmail: string;
  isFinal: boolean;
  submittedAt: string | null;
  updatedAt: string;
}

export default function AdminSubmissionsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [resolvedEventId, setResolvedEventId] = useState('');
  const [eventName, setEventName] = useState('');
  const [submissions, setSubmissions] = useState<AdminSubmissionRow[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'final' | 'draft'>('all');

  const [enabled, setEnabled] = useState(false);
  const [openAtLocal, setOpenAtLocal] = useState('');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [requireCheckedIn, setRequireCheckedIn] = useState(true);
  const [allowEditsAfterFinal, setAllowEditsAfterFinal] = useState(false);
  const [publishGallery, setPublishGallery] = useState(false);
  const [votingOpen, setVotingOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const url = eventId
        ? `/api/admin/submissions?event=${encodeURIComponent(eventId)}`
        : '/api/admin/submissions';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load submissions');
      }
      setResolvedEventId(data.eventId || '');
      setEventName(data.eventName || '');
      setSubmissions(data.submissions || []);

      const cfg: SubmissionConfig = data.config || {};
      setEnabled(Boolean(cfg.enabled));
      setOpenAtLocal(toIstDatetimeLocalValue(cfg.openAt));
      setDeadlineLocal(toIstDatetimeLocalValue(cfg.deadline));
      setRequireCheckedIn(cfg.requireCheckedIn !== false);
      setAllowEditsAfterFinal(Boolean(cfg.allowEditsAfterFinal));
      setPublishGallery(Boolean(cfg.publishGallery));
      setVotingOpen(Boolean(cfg.votingOpen));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load submissions');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedEventId) return;

    const openAtIso = openAtLocal ? parseIstDatetimeLocal(openAtLocal) : null;
    const deadlineIso = deadlineLocal ? parseIstDatetimeLocal(deadlineLocal) : null;

    setSavingConfig(true);
    try {
      const res = await fetch('/api/admin/submissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateConfig',
          eventId: resolvedEventId,
          config: {
            enabled,
            openAt: openAtIso,
            deadline: deadlineIso,
            requireCheckedIn,
            allowEditsAfterFinal,
            publishGallery,
            votingOpen,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to update submission settings');
        return;
      }
      toast.success('Submission settings saved');
      await loadData();
    } catch {
      toast.error('Network error while saving settings');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleFinal = async (row: AdminSubmissionRow) => {
    try {
      const res = await fetch('/api/admin/submissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggleFinal',
          submissionId: row.id,
          isFinal: !row.isFinal,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to update status');
        return;
      }
      toast.success(!row.isFinal ? 'Marked as finalized' : 'Unlocked back to draft');
      await loadData();
    } catch {
      toast.error('Network error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/submissions?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        toast.error('Failed to delete submission');
        return;
      }
      toast.success('Submission removed');
      setSubmissions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      toast.error('Network error');
    }
  };

  const filtered = submissions.filter((s) => {
    if (filterStatus === 'final' && !s.isFinal) return false;
    if (filterStatus === 'draft' && s.isFinal) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.projectTitle.toLowerCase().includes(q) ||
      s.teamName.toLowerCase().includes(q) ||
      s.teamId.toLowerCase().includes(q) ||
      s.track.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-xs">
        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-primary" />
        Loading Submissions Console...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white">Project Submissions ({eventName})</h1>
          <p className="text-neutral-400 mt-0.5">
            Control submission deadlines, unlock drafts, export CSV, and publish the public showcase.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/projects"
            target="_blank"
            className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            /projects
          </Link>
          <a
            href={
              resolvedEventId
                ? `/api/admin/submissions/export?event=${encodeURIComponent(resolvedEventId)}`
                : '/api/admin/submissions/export'
            }
            className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Configuration Form */}
      <form
        onSubmit={handleSaveConfig}
        className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Submission Window &amp; Showcase Rules</h2>
          <button
            type="submit"
            disabled={savingConfig}
            className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingConfig ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Enable Submissions</span>
          </label>
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={requireCheckedIn}
              onChange={(e) => setRequireCheckedIn(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Require Check-In</span>
          </label>
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={allowEditsAfterFinal}
              onChange={(e) => setAllowEditsAfterFinal(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Allow Edit After Final</span>
          </label>
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={publishGallery}
              onChange={(e) => setPublishGallery(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Publish /projects Gallery</span>
          </label>
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={votingOpen}
              onChange={(e) => setVotingOpen(e.target.checked)}
              className="accent-orange-500"
            />
            <span>People&apos;s Choice Voting</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-neutral-400 mb-1">Opens At (IST, optional)</label>
            <input
              type="datetime-local"
              value={openAtLocal}
              onChange={(e) => setOpenAtLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-neutral-400 mb-1">Submission Deadline (IST, optional)</label>
            <input
              type="datetime-local"
              value={deadlineLocal}
              onChange={(e) => setDeadlineLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
            />
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['all', 'final', 'draft'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterStatus(tab)}
              className={`px-3 py-1.5 rounded-lg border uppercase font-bold cursor-pointer ${
                filterStatus === tab
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-white/10 bg-white/5 text-neutral-400'
              }`}
            >
              {tab} (
              {tab === 'all'
                ? submissions.length
                : tab === 'final'
                  ? submissions.filter((s) => s.isFinal).length
                  : submissions.filter((s) => !s.isFinal).length}
              )
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team, title, track..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-white/10 bg-[#12121c] text-neutral-400">
          No project submissions match your filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => (
            <div
              key={row.id}
              className="p-4 rounded-xl border border-white/10 bg-[#12121c] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-primary/15 text-primary font-bold">
                    {row.teamId}
                  </span>
                  <span className="font-bold text-white text-sm truncate">
                    {row.projectTitle}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      row.isFinal
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {row.isFinal ? 'Finalized' : 'Draft'}
                  </span>
                </div>
                <p className="text-neutral-400">
                  Team: {row.teamName} | Track: {row.track} | By: {row.submittedByEmail}
                </p>
                {row.tagline && <p className="text-neutral-300">{row.tagline}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {row.repoUrl && (
                    <a
                      href={row.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-300 hover:underline inline-flex items-center gap-1"
                    >
                      <FolderGit2 className="w-3.5 h-3.5" /> Repo
                    </a>
                  )}
                  {row.demoUrl && (
                    <a
                      href={row.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Globe className="w-3.5 h-3.5" /> Demo
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFinal(row)}
                  className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {row.isFinal ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {row.isFinal ? 'Unlock Draft' : 'Lock Final'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(row.id)}
                  aria-label={`Delete submission for ${row.teamId}`}
                  className="p-2 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
