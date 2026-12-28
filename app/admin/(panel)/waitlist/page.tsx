'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Copy, RefreshCw, Send, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  PortalEmptyState,
  PortalPageHeader,
  PortalStatusPill,
} from '@/components/portal/PortalPrimitives';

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
    <div className="space-y-6 max-w-6xl mx-auto">
      <PortalPageHeader
        eyebrow={eventName || 'Active Edition'}
        title="Priority Waitlist"
        description="Promote waitlisted teams to send a 24-hour private registration link bypassing max capacity."
        actions={
          <button
            type="button"
            onClick={loadData}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label)] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-white/[0.08] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        }
      />

      {latestInviteUrl && (
        <div className="p-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 space-y-2.5">
          <p className="text-sm font-semibold text-[var(--portal-success)]">
            24-Hour Private Registration Invite Link
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={latestInviteUrl}
              className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--portal-bg)] border border-[var(--portal-hairline-strong)] text-[var(--portal-label)] font-mono text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(latestInviteUrl);
                toast.success('Copied invite link');
              }}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-black text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <PortalEmptyState
          icon={Users}
          title="No teams on the waitlist"
          description="When max team capacity is reached, teams can join the waitlist from /waitlist."
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry, idx) => (
            <div
              key={entry.id}
              className="p-5 rounded-2xl border border-[var(--portal-hairline)] bg-[var(--portal-surface)] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[var(--portal-accent-text)]">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold text-[var(--portal-label)] text-[15px]">
                    {entry.teamName}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full border border-[var(--portal-hairline)] bg-[var(--portal-elevated)] text-xs text-[var(--portal-label-2)]">
                    {entry.track}
                  </span>
                  <PortalStatusPill
                    tone={
                      entry.status === 'converted'
                        ? 'success'
                        : entry.status === 'invited'
                          ? 'accent'
                          : 'warning'
                    }
                  >
                    {entry.status}
                  </PortalStatusPill>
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
