'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Copy, RefreshCw, Send, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';

interface WaitlistEntryRow {
  id: string;
  teamName: string;
  track: string;
  leaderName: string;
  leaderEmail: string;
  leaderPhone: string;
  college: string;
  memberCount: number;
  status: 'waiting' | 'invited' | 'converted' | 'expired';
  inviteExpiresAt: string | null;
  createdAt: string;
}

export default function AdminWaitlistPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<WaitlistEntryRow[]>([]);
  const [eventName, setEventName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = eventId ? `?event=${encodeURIComponent(eventId)}` : '';
      const res = await fetch(`/api/admin/waitlist${q}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load waitlist');
      setEventName(data.eventName || '');
      setEntries(data.entries || []);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load waitlist');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePromote = async (entry: WaitlistEntryRow) => {
    setBusyId(entry.id);
    try {
      const res = await fetch('/api/admin/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryId: entry.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to promote waitlist entry');
        return;
      }
      setLatestInviteUrl(json.inviteUrl || null);
      toast.success(
        json.emailSent
          ? `Promoted ${entry.teamName} and emailed 24h invite link!`
          : `Promoted ${entry.teamName}! Copy the 24h invite link below.`
      );
      await loadData();
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/waitlist?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        toast.error('Failed to remove entry');
        return;
      }
      toast.success('Waitlist entry deleted');
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } catch {
      toast.error('Network error');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-xs">
        <RefreshCw className="w-4 h-4 animate-spin mr-2 text-primary" />
        Loading Priority Waitlist...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto font-mono text-xs">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Priority Waitlist ({eventName})
          </h1>
          <p className="text-neutral-400 mt-0.5">
            Promote waitlisted teams to send a 24-hour private registration link bypassing max capacity.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {latestInviteUrl && (
        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2">
          <p className="font-bold text-emerald-300">24-Hour Private Registration Invite Link:</p>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={latestInviteUrl}
              className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white"
            />
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(latestInviteUrl);
                toast.success('Copied invite link');
              }}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 text-black font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-white/10 bg-[#12121c] text-neutral-400">
          No teams on the waitlist yet.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry, idx) => (
            <div
              key={entry.id}
              className="p-4 rounded-xl border border-white/10 bg-[#12121c] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-primary font-bold">#{idx + 1}</span>
                  <span className="font-bold text-white text-sm">{entry.teamName}</span>
                  <span className="px-2 py-0.5 rounded border border-white/15 bg-black/30 text-neutral-300">
                    {entry.track}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      entry.status === 'converted'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : entry.status === 'invited'
                          ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {entry.status}
                  </span>
                </div>
                <p className="text-neutral-400">
                  Leader: {entry.leaderName} ({entry.leaderEmail} | {entry.leaderPhone}) |{' '}
                  {entry.college} | {entry.memberCount} members
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {entry.status !== 'converted' && (
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={() => handlePromote(entry)}
                    className="px-3.5 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {entry.status === 'invited' ? 'Resend Invite' : 'Promote & Invite'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(entry.id)}
                  className="p-2 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 cursor-pointer"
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
