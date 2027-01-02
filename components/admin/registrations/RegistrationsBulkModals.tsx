'use client';

import { useState, useRef } from 'react';
import { Mail, Send, AlertTriangle, X } from 'lucide-react';
import { toast } from 'sonner';

interface BulkProgressState {
  active: boolean;
  cancelled: boolean;
  sent: number;
  failed: number;
  total: number;
}

interface BulkEmailDispatchBarProps {
  eventId: string;
  selectedTeamIds: string[];
  onClearSelection: () => void;
  onComplete: () => void;
}

export function BulkEmailDispatchBar({
  eventId,
  selectedTeamIds,
  onClearSelection,
  onComplete,
}: BulkEmailDispatchBarProps) {
  const [bulkProgress, setBulkProgress] = useState<BulkProgressState | null>(null);
  const bulkCancelledRef = useRef(false);

  const runBulkSend = async (filter: string, teamIds?: string[]) => {
    try {
      const dryRes = await fetch('/api/admin/emails/send-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          templateKey: 'confirmation',
          filter,
          teamIds,
          dryRun: true,
        }),
      });
      const dryData = await dryRes.json();
      if (!dryRes.ok) {
        toast.error(dryData.error || 'Failed to calculate quota');
        return;
      }
      if (dryData.teamCount === 0) {
        toast.info('No matching teams to email.');
        return;
      }
      if (
        !confirm(
          `This will send ${dryData.estimatedEmails} email(s) to ${dryData.teamCount} team(s) (${dryData.remainingQuota} left in today's quota). Continue?`
        )
      ) {
        return;
      }

      bulkCancelledRef.current = false;
      let totalSent = 0;
      let totalFailed = 0;
      let afterTeamId: string | undefined = undefined;
      const totalTarget = dryData.teamCount;
      setBulkProgress({ active: true, cancelled: false, sent: 0, failed: 0, total: totalTarget });

      while (!bulkCancelledRef.current) {
        const res: Response = await fetch('/api/admin/emails/send-bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: eventId || undefined,
            templateKey: 'confirmation',
            filter,
            teamIds,
            ...(afterTeamId ? { afterTeamId } : {}),
          }),
        });
        const data: {
          error?: string;
          sent?: number;
          failed?: number;
          remaining?: number;
          nextCursor?: string | null;
          dailyLimitReached?: boolean;
        } = await res.json();
        if (!res.ok) {
          toast.error(data.error || 'Bulk send stopped');
          break;
        }
        totalSent += data.sent || 0;
        totalFailed += data.failed || 0;
        setBulkProgress((prev) =>
          prev
            ? {
                ...prev,
                cancelled: bulkCancelledRef.current,
                sent: totalSent,
                failed: totalFailed,
              }
            : null
        );

        if (bulkCancelledRef.current) {
          toast.info('Bulk dispatch cancelled.');
          break;
        }
        if (data.dailyLimitReached) {
          toast.warning('Daily limit reached: continue tomorrow.');
          break;
        }
        if (
          !data.nextCursor ||
          (data.remaining ?? 0) <= 0 ||
          (data.sent === 0 && data.failed === 0)
        ) {
          break;
        }
        afterTeamId = data.nextCursor;
      }

      toast.success(`Bulk dispatch finished: ${totalSent} sent, ${totalFailed} failed`);
      onClearSelection();
      onComplete();
    } catch {
      toast.error('Network error during bulk dispatch');
    } finally {
      setBulkProgress(null);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-white/10 bg-[#12121c] flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={selectedTeamIds.length === 0 || Boolean(bulkProgress)}
          onClick={() => runBulkSend('selected', selectedTeamIds)}
          className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1.5 disabled:opacity-40"
        >
          <Send className="w-3.5 h-3.5" />
          Send to Selected ({selectedTeamIds.length})
        </button>
        <button
          type="button"
          disabled={Boolean(bulkProgress)}
          onClick={() => runBulkSend('not_sent')}
          className="px-3.5 py-2 rounded-lg bg-primary text-black font-bold flex items-center gap-1.5 disabled:opacity-40"
        >
          <Mail className="w-3.5 h-3.5" />
          Send to All Pending
        </button>
      </div>

      {bulkProgress && (
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="flex-1">
            <div className="flex justify-between text-[11px] text-neutral-300 mb-1">
              <span>
                Sending: {bulkProgress.sent + bulkProgress.failed} / {bulkProgress.total}
              </span>
              <span>
                {bulkProgress.sent} sent, {bulkProgress.failed} failed
              </span>
            </div>
            <div className="h-2 rounded bg-black/50 overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      ((bulkProgress.sent + bulkProgress.failed) /
                        Math.max(1, bulkProgress.total)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              bulkCancelledRef.current = true;
              setBulkProgress((prev) => (prev ? { ...prev, cancelled: true } : null));
            }}
            className="px-3 py-1.5 rounded border border-red-500/40 text-red-300 hover:bg-red-500/10"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

interface DeleteAllTeamsModalProps {
  open: boolean;
  total: number;
  eventId: string;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAllTeamsModal({
  open,
  total,
  eventId,
  onClose,
  onDeleted,
}: DeleteAllTeamsModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);

  if (!open) return null;

  const handleClose = () => {
    setConfirmText('');
    onClose();
  };

  const handleDeleteAllTeams = async () => {
    if (confirmText.trim() !== 'DELETE ALL') {
      toast.error('Please type DELETE ALL to confirm.');
      return;
    }
    setDeletingAll(true);
    try {
      const params = new URLSearchParams();
      if (eventId) params.set('event', eventId);
      const res = await fetch(`/api/admin/teams?${params.toString()}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          confirmText: confirmText.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete all registrations');
        return;
      }
      toast.success(data.message || 'All registrations deleted.');
      setConfirmText('');
      onDeleted();
    } catch {
      toast.error('Network error deleting all registrations');
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#12121c] p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-400">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2 className="text-base font-bold text-white">Delete All Registrations?</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-neutral-400 hover:text-white"
            aria-label="Close delete all dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-neutral-300 leading-relaxed">
          This will permanently delete all <strong className="text-white">{total}</strong>{' '}
          registered team(s), their member rosters, check-in records, and issued certificates for
          this edition. This action cannot be undone.
        </p>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1.5">
            Type <span className="text-red-300 font-bold">DELETE ALL</span> to confirm
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE ALL"
            className="w-full px-3 py-2 rounded-lg bg-black/50 border border-red-500/30 text-white text-xs font-mono focus:outline-none focus:border-red-400"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-neutral-300 font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deletingAll || confirmText.trim() !== 'DELETE ALL'}
            onClick={handleDeleteAllTeams}
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {deletingAll ? 'Deleting...' : `Delete All (${total})`}
          </button>
        </div>
      </div>
    </div>
  );
}
