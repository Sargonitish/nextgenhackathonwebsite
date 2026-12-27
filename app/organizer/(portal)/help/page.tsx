'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, HandHelping, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { HELP_CATEGORY_LABELS } from '@/lib/venueOps';

interface HelpTicketRow {
  id: string;
  teamId: string;
  teamName: string;
  tableNumber: string;
  category: 'mentorship' | 'technical' | 'logistics' | 'power_wifi';
  description: string;
  status: 'open' | 'claimed' | 'resolved';
  claimedByName: string | null;
  claimedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export default function OrganizerHelpQueuePage() {
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<HelpTicketRow[]>([]);
  const [tab, setTab] = useState<'open' | 'claimed' | 'resolved' | 'all'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/organizer/help-tickets', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTickets(data.tickets || []);
      }
    } catch {
      if (!silent) toast.error('Failed to load help queue');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const { updatedLabel } = useLiveRefresh({
    onRefresh: () => loadQueue(true),
    intervalMs: 10_000,
  });

  const handleAction = async (ticketId: string, action: 'claim' | 'resolve' | 'reopen') => {
    setBusyId(ticketId);
    try {
      const res = await fetch('/api/organizer/help-tickets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId, action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not update ticket');
        await loadQueue(true);
        return;
      }
      toast.success(
        action === 'claim'
          ? 'Ticket claimed! Head to their table.'
          : action === 'resolve'
            ? 'Marked as resolved'
            : 'Ticket reopened'
      );
      await loadQueue(true);
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const claimedCount = tickets.filter((t) => t.status === 'claimed').length;
  const resolvedCount = tickets.filter((t) => t.status === 'resolved').length;

  const filtered = tickets.filter((t) => (tab === 'all' ? true : t.status === tab));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <HandHelping className="w-6 h-6 text-signal" aria-hidden="true" />
            Mentor &amp; Table Help Queue
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Live sync ({updatedLabel}). Claim tickets before walking over so mentors never duplicate trips.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadQueue(false)}
          className="self-start px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 font-mono text-xs">
        {(
          [
            { key: 'open', label: `Open (${openCount})` },
            { key: 'claimed', label: `In Progress (${claimedCount})` },
            { key: 'resolved', label: `Resolved (${resolvedCount})` },
            { key: 'all', label: `All (${tickets.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`px-3.5 py-2 rounded-xl border font-bold cursor-pointer ${
              tab === item.key
                ? 'border-signal bg-signal text-[#0A0B0F]'
                : 'border-white/10 bg-[#12141C] text-slate-300 hover:border-white/25'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-400 font-mono text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
          <span>Loading live help queue...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-2xl border border-white/10 bg-[#12141C] text-center font-mono text-xs text-slate-400">
          No {tab === 'all' ? '' : tab} help requests right now.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="p-5 rounded-2xl border border-white/10 bg-[#12141C] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="px-2 py-0.5 rounded bg-signal/15 text-signal font-bold">
                    {t.teamId}
                  </span>
                  <span className="font-bold text-white">{t.teamName}</span>
                  {t.tableNumber && (
                    <span className="px-2 py-0.5 rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 font-bold">
                      Table: {t.tableNumber}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded border border-white/10 bg-black/30 text-slate-300">
                    {HELP_CATEGORY_LABELS[t.category] || t.category}
                  </span>
                </div>

                <p className="text-sm text-slate-200">{t.description}</p>

                <p className="font-mono text-[11px] text-slate-400 flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {new Date(t.createdAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}{' '}
                    IST
                  </span>
                  {t.claimedByName && (
                    <span className="text-amber-300">
                      | Claimed by {t.claimedByName}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 font-mono text-xs">
                {t.status === 'open' && (
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => handleAction(t.id, 'claim')}
                    className="min-h-[40px] px-4 rounded-xl bg-signal text-[#0A0B0F] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Claim &amp; Walk Over
                  </button>
                )}
                {(t.status === 'open' || t.status === 'claimed') && (
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => handleAction(t.id, 'resolve')}
                    className="min-h-[40px] px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Resolve
                  </button>
                )}
                {t.status === 'resolved' && (
                  <button
                    type="button"
                    disabled={busyId === t.id}
                    onClick={() => handleAction(t.id, 'reopen')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-white/15 bg-white/5 text-slate-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reopen
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
