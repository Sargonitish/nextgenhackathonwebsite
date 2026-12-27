'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Trash2,
  Trophy,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import type { JudgingConfig, JudgingCriterion } from '@/db/schema';
import type { RankedTeamSummary } from '@/lib/judging';

interface AdminJudgeItem {
  id: string;
  name: string;
  email: string;
  organization: string;
  assignedTracks: string[];
  status?: 'pending' | 'approved' | 'rejected' | 'suspended';
  organizerId?: string | null;
  active: boolean;
  lastSeenAt: string | null;
  scoresCount: number;
}

export default function AdminJudgingPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [creatingJudge, setCreatingJudge] = useState(false);
  const [resolvedEventId, setResolvedEventId] = useState('');
  const [eventName, setEventName] = useState('');
  const [tracks, setTracks] = useState<string[]>([]);
  const [judgesList, setJudgesList] = useState<AdminJudgeItem[]>([]);
  const [ranked, setRanked] = useState<RankedTeamSummary[]>([]);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [requireSubmission, setRequireSubmission] = useState(true);
  const [requireCheckedIn, setRequireCheckedIn] = useState(true);
  const [signupOpen, setSignupOpen] = useState(true);
  const [signupCode, setSignupCode] = useState('');
  const [criteria, setCriteria] = useState<JudgingCriterion[]>([]);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newOrg, setNewOrg] = useState('');
  const [newTracks, setNewTracks] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = eventId ? `?event=${encodeURIComponent(eventId)}` : '';
      const [judgeRes, rankRes] = await Promise.all([
        fetch(`/api/admin/judging${q}`, { cache: 'no-store' }),
        fetch(`/api/admin/judging/rankings${q}`, { cache: 'no-store' }),
      ]);
      const jData = await judgeRes.json().catch(() => ({}));
      if (!judgeRes.ok) throw new Error(jData.error || 'Failed to load judging data');

      setResolvedEventId(jData.eventId || '');
      setEventName(jData.eventName || '');
      setTracks(jData.tracks || []);
      setJudgesList(jData.judges || []);

      const cfg: JudgingConfig = jData.config || {};
      setEnabled(Boolean(cfg.enabled));
      setRequireSubmission(cfg.requireSubmission !== false);
      setRequireCheckedIn(cfg.requireCheckedIn !== false);
      setSignupOpen(cfg.signupOpen !== false);
      setSignupCode(cfg.signupCode || '');
      setCriteria(Array.isArray(cfg.criteria) ? cfg.criteria : []);

      if (rankRes.ok) {
        const rData = await rankRes.json().catch(() => ({}));
        setRanked(rData.ranked || []);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load judging console');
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
    setSavingConfig(true);
    try {
      const res = await fetch('/api/admin/judging', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateConfig',
          eventId: resolvedEventId,
          config: {
            enabled,
            requireSubmission,
            requireCheckedIn,
            signupOpen,
            signupCode: signupCode.trim() || null,
            criteria,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to save rubric');
        return;
      }
      toast.success('Judging rubric saved');
    } catch {
      toast.error('Network error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedEventId || !newName.trim()) return;
    setCreatingJudge(true);
    try {
      const res = await fetch('/api/admin/judging', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: resolvedEventId,
          name: newName.trim(),
          email: newEmail.trim(),
          organization: newOrg.trim(),
          assignedTracks: newTracks,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to create judge');
        return;
      }
      setLatestInviteUrl(json.inviteUrl || null);
      setNewName('');
      setNewEmail('');
      setNewOrg('');
      setNewTracks([]);
      toast.success('Judge invite created! Copy the magic link below.');
      await loadData();
    } catch {
      toast.error('Network error');
    } finally {
      setCreatingJudge(false);
    }
  };

  const handleRegenerateLink = async (judgeId: string) => {
    try {
      const res = await fetch('/api/admin/judging', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'regenerateToken', judgeId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to regenerate link');
        return;
      }
      setLatestInviteUrl(json.inviteUrl || null);
      toast.success('New invite link generated');
    } catch {
      toast.error('Network error');
    }
  };

  const handleToggleJudge = async (judge: AdminJudgeItem) => {
    try {
      const res = await fetch('/api/admin/judging', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggleJudge',
          judgeId: judge.id,
          active: !judge.active,
        }),
      });
      if (!res.ok) {
        toast.error('Failed to update judge status');
        return;
      }
      toast.success(!judge.active ? 'Judge activated' : 'Judge revoked');
      await loadData();
    } catch {
      toast.error('Network error');
    }
  };

  const handleDecideJudge = async (judgeId: string, decision: 'approve' | 'reject') => {
    try {
      const res = await fetch('/api/admin/judging', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'decideJudge', judgeId, decision }),
      });
      if (!res.ok) {
        toast.error('Failed to update judge application');
        return;
      }
      toast.success(decision === 'approve' ? 'Judge approved' : 'Judge rejected');
      await loadData();
    } catch {
      toast.error('Network error');
    }
  };

  const handleDeleteJudge = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/judging?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        toast.error('Failed to remove judge');
        return;
      }
      toast.success('Judge removed');
      setJudgesList((prev) => prev.filter((j) => j.id !== id));
    } catch {
      toast.error('Network error');
    }
  };

  const addCriterion = () => {
    const idx = criteria.length + 1;
    setCriteria((prev) => [
      ...prev,
      {
        id: `criterion_${idx}`,
        label: `Criterion ${idx}`,
        description: '',
        maxScore: 10,
        weight: 20,
      },
    ]);
  };

  const copyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Copied invite link');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-xs">
        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-primary" />
        Loading Judging Console...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" />
            Judging &amp; Rubric Console ({eventName})
          </h1>
          <p className="text-neutral-400 mt-0.5">
            Define weighted criteria, generate magic judge links, and track live rankings.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Scores
        </button>
      </div>

      {latestInviteUrl && (
        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2">
          <p className="font-bold text-emerald-300">
            One-Time Judge Invite Link (copy now, hidden after reload):
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={latestInviteUrl}
              className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white"
            />
            <button
              type="button"
              onClick={() => copyInvite(latestInviteUrl)}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 text-black font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
        </div>
      )}

      {/* Rubric Configuration */}
      <form
        onSubmit={handleSaveConfig}
        className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Judging Rules &amp; Rubric</h2>
          <button
            type="submit"
            disabled={savingConfig}
            className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingConfig ? 'Saving...' : 'Save Rubric'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Enable Live Judging</span>
          </label>
          <label className="flex items-center gap-2 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={requireSubmission}
              onChange={(e) => setRequireSubmission(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Require Finalized Submission</span>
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
              checked={signupOpen}
              onChange={(e) => setSignupOpen(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Allow Judge Signup (/judge/signup)</span>
          </label>
        </div>

        <div>
          <label className="block text-neutral-400 mb-1">
            Judge Instant-Approval Code (Optional, leave blank to require manual admin approval)
          </label>
          <input
            type="text"
            maxLength={80}
            value={signupCode}
            onChange={(e) => setSignupCode(e.target.value)}
            placeholder="e.g. JURY-HACKX-26"
            className="w-full sm:max-w-sm px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
        </div>

        <div className="space-y-3">
          {criteria.map((c, idx) => (
            <div
              key={`${c.id}-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg border border-white/10 bg-black/30 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[10px] text-neutral-400 mb-1">ID</label>
                <input
                  type="text"
                  required
                  value={c.id}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, id: e.target.value } : item))
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[10px] text-neutral-400 mb-1">Label</label>
                <input
                  type="text"
                  required
                  value={c.label}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] text-neutral-400 mb-1">Max Score</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={c.maxScore}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, maxScore: Number(e.target.value) || 10 } : item
                      )
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] text-neutral-400 mb-1">Weight</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={c.weight}
                  onChange={(e) =>
                    setCriteria((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, weight: Number(e.target.value) || 10 } : item
                      )
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-black/50 border border-white/15 text-white"
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={criteria.length <= 1}
                  onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 rounded border border-red-500/30 bg-red-500/10 text-red-300 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={criteria.length >= 12}
            onClick={addCriterion}
            className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Criterion
          </button>
        </div>
      </form>

      {/* Add Judge */}
      <form
        onSubmit={handleCreateJudge}
        className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4"
      >
        <h2 className="text-sm font-bold text-white">Invite Judge</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Judge Full Name *"
            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Email (optional)"
            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
          <input
            type="text"
            value={newOrg}
            onChange={(e) => setNewOrg(e.target.value)}
            placeholder="Company / Role (optional)"
            className="px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
        </div>

        {tracks.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-neutral-400">Assigned Tracks (leave all unchecked for All Tracks):</p>
            <div className="flex flex-wrap gap-2">
              {tracks.map((t) => {
                const checked = newTracks.includes(t);
                return (
                  <label
                    key={t}
                    className={`px-2.5 py-1 rounded border cursor-pointer inline-flex items-center gap-1.5 ${
                      checked
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-white/15 bg-black/30 text-neutral-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewTracks((prev) =>
                          prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                        )
                      }
                      className="accent-orange-500"
                    />
                    <span>{t}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={creatingJudge}
          className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          {creatingJudge ? 'Creating...' : 'Create Judge & Generate Link'}
        </button>
      </form>

      {/* Judges List */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-3">
        <h2 className="text-sm font-bold text-white">Judges ({judgesList.length})</h2>
        {judgesList.length === 0 ? (
          <p className="text-neutral-400">No judges invited yet.</p>
        ) : (
          <div className="space-y-2.5">
            {judgesList.map((j) => (
              <div
                key={j.id}
                className="p-3.5 rounded-lg border border-white/10 bg-black/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">{j.name}</span>
                    {j.organization && (
                      <span className="text-neutral-400">({j.organization})</span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        j.status === 'pending'
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          : j.active && j.status !== 'rejected'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-red-500/40 bg-red-500/10 text-red-300'
                      }`}
                    >
                      {j.status === 'pending'
                        ? 'Pending Approval'
                        : j.active && j.status !== 'rejected'
                          ? 'Active'
                          : 'Revoked'}
                    </span>
                  </div>
                  <p className="text-neutral-400 mt-0.5">
                    {j.email ? `${j.email} | ` : ''}Tracks:{' '}
                    {j.assignedTracks?.length ? j.assignedTracks.join(', ') : 'All'} | Scored:{' '}
                    <strong className="text-primary">{j.scoresCount}</strong> teams
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {j.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDecideJudge(j.id, 'approve')}
                        className="px-2.5 py-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecideJudge(j.id, 'reject')}
                        className="px-2.5 py-1.5 rounded border border-red-500/40 bg-red-500/15 text-red-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRegenerateLink(j.id)}
                    className="px-2.5 py-1.5 rounded border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    New Link
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleJudge(j)}
                    className="px-2.5 py-1.5 rounded border border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {j.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    {j.active ? 'Revoke' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteJudge(j.id)}
                    className="p-1.5 rounded border border-red-500/30 bg-red-500/10 text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Aggregated Standings */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-primary" />
            Live Aggregated Standings ({ranked.length})
          </h2>
          <span className="text-neutral-400">
            Import into Results Studio from /admin/results
          </span>
        </div>
        {ranked.length === 0 ? (
          <p className="text-neutral-400">No judge scores recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {ranked.map((item, idx) => (
              <div
                key={item.teamRecordId}
                className="p-3 rounded-lg border border-white/10 bg-black/30 flex items-center justify-between gap-3"
              >
                <div>
                  <span className="text-primary font-bold mr-2">#{idx + 1}</span>
                  <span className="font-bold text-white">
                    {item.projectTitle || item.teamName}
                  </span>
                  <span className="text-neutral-400 ml-2">
                    ({item.teamName} | {item.teamId} | {item.track})
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-sm font-bold text-emerald-300">{item.averagePercent}%</span>
                  <span className="block text-[10px] text-neutral-400">
                    {item.judgeCount} judge(s)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
