'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  UserCheck,
  Search,
  Filter,
  Download,
  Trash2,
  Eye,
  RefreshCw,
  X,
  Users,
  ChevronLeft,
  ChevronRight,
  Mail,
  Send,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Printer,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import HoldToConfirmButton from '@/components/shared/HoldToConfirmButton';
import ScrollFadeList from '@/components/shared/ScrollFadeList';
import SelectDropdown from '@/components/shared/SelectDropdown';
import { generateTableTentsPdf } from '@/lib/tableTentsPdf';
import { PortalPageHeader } from '@/components/portal/PortalPrimitives';

export default function RegistrationsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [teams, setTeams] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [track, setTrack] = useState('');
  const [checkedIn, setCheckedIn] = useState('');
  const [emailStatusFilter, setEmailStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);
  const [printingTents, setPrintingTents] = useState(false);
  const [assigningTables, setAssigningTables] = useState(false);

  // Email Dispatch State
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [sendingTeamId, setSendingTeamId] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{
    active: boolean;
    cancelled: boolean;
    sent: number;
    failed: number;
    total: number;
  } | null>(null);

  // Detail Modal
  const [selectedTeam, setSelectedTeam] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotLoading, setScreenshotLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const prevTotalRef = useRef<number | null>(null);
  const bulkCancelledRef = useRef(false);
  const searchRef = useRef(search);

  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  const fetchTeams = useCallback(
    async (
      targetPage = 1,
      opts?: { silent?: boolean; searchQuery?: string }
    ) => {
      const silent = Boolean(opts?.silent);
      const activeSearch = (opts?.searchQuery ?? searchRef.current).trim();
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (eventId) params.set('event', eventId);
        params.set('page', String(targetPage));
        params.set('limit', '15');
        if (activeSearch) params.set('search', activeSearch);
        if (track) params.set('track', track);
        if (checkedIn) params.set('checkedIn', checkedIn);
        if (emailStatusFilter) params.set('emailStatus', emailStatusFilter);
        if (paymentStatusFilter) params.set('paymentStatus', paymentStatusFilter);

        const res = await fetch(`/api/admin/teams?${params.toString()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          const nextTeams = data.teams || [];
          const nextTotal = data.total || 0;

          if (
            silent &&
            prevTotalRef.current !== null &&
            nextTotal > prevTotalRef.current &&
            !activeSearch &&
            !track &&
            !checkedIn &&
            !emailStatusFilter &&
            !paymentStatusFilter
          ) {
            const diff = nextTotal - prevTotalRef.current;
            toast.info(
              `${diff} new team registration${diff === 1 ? '' : 's'} received`
            );
          }
          if (
            !activeSearch &&
            !track &&
            !checkedIn &&
            !emailStatusFilter &&
            !paymentStatusFilter
          ) {
            prevTotalRef.current = nextTotal;
          }

          setTeams(nextTeams);
          setTotal(nextTotal);
          setPage(data.page || 1);
          setPages(data.pages || 1);
          setSelectedTeam((prev: any) => {
            if (!prev) return null;
            const updated = nextTeams.find((t: any) => t._id === prev._id);
            return updated || prev;
          });
        }
      } catch {
        if (!silent) toast.error('Failed to load teams');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId, track, checkedIn, emailStatusFilter, paymentStatusFilter]
  );

  const { liveEnabled, toggleLive, isSyncing, updatedLabel, triggerRefresh } =
    useLiveRefresh({
      onRefresh: () => fetchTeams(page, { silent: true }),
      intervalMs: 10_000,
    });

  useEffect(() => {
    fetchTeams(1);
  }, [fetchTeams]);

  const toggleSelectTeam = (teamId: string) => {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

  const handleSingleSend = async (teamId: string) => {
    setSendingTeamId(teamId);
    try {
      const res = await fetch('/api/admin/emails/send-team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId,
          templateKey: 'confirmation',
          eventId: eventId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to send email');
      } else {
        toast.success(data.message || `Email sent to ${teamId}`);
      }
      fetchTeams(page);
    } catch {
      toast.error('Network error sending email');
    } finally {
      setSendingTeamId(null);
    }
  };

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
        if (!data.nextCursor || (data.remaining ?? 0) <= 0 || (data.sent === 0 && data.failed === 0)) {
          break;
        }
        afterTeamId = data.nextCursor;
      }

      toast.success(`Bulk dispatch finished: ${totalSent} sent, ${totalFailed} failed`);
      setSelectedTeamIds([]);
      fetchTeams(page);
    } catch {
      toast.error('Network error during bulk dispatch');
    } finally {
      setBulkProgress(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTeams(1, { searchQuery: search });
  };

  const handleExportCsv = () => {
    const url = eventId
      ? `/api/admin/teams/export?event=${eventId}`
      : '/api/admin/teams/export';
    window.location.href = url;
    toast.success('Downloading CSV export...');
  };

  const handlePaymentAction = async (
    teamMongoId: string,
    action: 'verify' | 'reject',
    reason?: string
  ) => {
    setPaymentActionLoading(true);
    try {
      const res = await fetch(`/api/admin/teams/${teamMongoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(action === 'reject' ? { reason: reason || 'Payment could not be verified' } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || `Failed to ${action} payment`);
        return;
      }
      if (data.team) {
        setSelectedTeam(data.team);
      }
      if (data.emailWarning) {
        toast.warning(data.emailWarning);
      } else {
        toast.success(action === 'verify' ? 'Payment verified!' : 'Payment rejected.');
      }
      fetchTeams(page);
    } catch {
      toast.error(`Network error while trying to ${action} payment`);
    } finally {
      setPaymentActionLoading(false);
    }
  };

  const loadPaymentScreenshot = async (teamMongoId: string) => {
    setScreenshotLoading(true);
    setScreenshotUrl(null);
    try {
      const res = await fetch(`/api/admin/teams/${teamMongoId}/screenshot`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to load payment screenshot');
        return;
      }
      setScreenshotUrl(data.url);
    } catch {
      toast.error('Network error loading payment screenshot');
    } finally {
      setScreenshotLoading(false);
    }
  };

  const handleDeleteTeam = async (id: string, name: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/teams/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete team');
        return;
      }
      toast.success(data.message || 'Team deleted');
      setSelectedTeam(null);
      fetchTeams(page);
    } catch {
      toast.error('Network error deleting team');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAllTeams = async () => {
    if (deleteAllConfirmText.trim() !== 'DELETE ALL') {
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
          confirmText: deleteAllConfirmText.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete all registrations');
        return;
      }
      toast.success(data.message || 'All registrations deleted.');
      setShowDeleteAllModal(false);
      setDeleteAllConfirmText('');
      setSelectedTeam(null);
      fetchTeams(1);
    } catch {
      toast.error('Network error deleting all registrations');
    } finally {
      setDeletingAll(false);
    }
  };

  const handleAutoAssignTables = async () => {
    setAssigningTables(true);
    try {
      const res = await fetch('/api/admin/teams/assign-tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          onlyUnassigned: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to auto-assign table numbers');
        return;
      }
      const updatedCount = Number(data.updatedCount || 0);
      if (updatedCount > 0) {
        toast.success(`Assigned table numbers to ${updatedCount} team${updatedCount === 1 ? '' : 's'}.`);
      } else {
        toast.info('All teams already have table numbers assigned.');
      }
      await fetchTeams(page);
    } catch {
      toast.error('Network error while auto-assigning table numbers');
    } finally {
      setAssigningTables(false);
    }
  };

  const handlePrintTableTents = async () => {
    const targetTeams =
      selectedTeamIds.length > 0
        ? teams.filter((t) => selectedTeamIds.includes(t.teamId))
        : teams;

    if (targetTeams.length === 0) {
      toast.info('No teams available to print table tents.');
      return;
    }

    setPrintingTents(true);
    try {
      let tentEventName = 'HackX 2026';
      let tentQrDesign = null;
      let tentLogoUrl = null;
      try {
        const siteRes = await fetch('/api/public/site');
        if (siteRes.ok) {
          const siteJson = await siteRes.json();
          if (siteJson?.event?.name) tentEventName = siteJson.event.name;
          if (siteJson?.event?.branding?.qrDesign) tentQrDesign = siteJson.event.branding.qrDesign;
          if (siteJson?.event?.branding?.logoUrl) tentLogoUrl = siteJson.event.branding.logoUrl;
        }
      } catch {}

      await generateTableTentsPdf({
        eventName: tentEventName,
        siteOrigin: window.location.origin,
        qrDesign: tentQrDesign,
        eventLogoUrl: tentLogoUrl,
        teams: targetTeams.map((t) => ({
          teamId: t.teamId,
          teamName: t.teamName,
          track: t.track,
          tableNumber: t.tableNumber || null,
          college: t.members?.[0]?.college || null,
          memberCount: t.members?.length || 0,
        })),
      });
      toast.success(`Generated printable Table Tents PDF for ${targetTeams.length} team(s).`);
    } catch {
      toast.error('Failed to generate Table Tents PDF');
    } finally {
      setPrintingTents(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PortalPageHeader
        eyebrow="Live Operations"
        title={`Registered Teams (${total})`}
        description="Participant database, payment approvals, member rosters, and printable table tents."
        actions={
          <>
            <button
              type="button"
              onClick={toggleLive}
              className={`min-h-[38px] px-3.5 rounded-xl border text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                liveEnabled
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-[var(--portal-success)]'
                  : 'border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)]'
              }`}
              title={liveEnabled ? 'Click to pause auto-refresh' : 'Click to resume auto-refresh'}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveEnabled ? 'bg-emerald-400' : 'bg-[var(--portal-label-2)]'
                }`}
              />
              <span>{liveEnabled ? `Live (${updatedLabel})` : 'Auto-refresh paused'}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerRefresh()}
              disabled={isSyncing}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)] flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh now"
              aria-label="Refresh teams now"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              disabled={total === 0 || assigningTables}
              onClick={handleAutoAssignTables}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
              title="Auto-assign track-grouped table numbers to unassigned teams"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>{assigningTables ? 'Assigning...' : 'Auto-Assign Tables'}</span>
            </button>
            <button
              type="button"
              disabled={total === 0 || printingTents}
              onClick={handlePrintTableTents}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {printingTents
                  ? 'Generating PDF...'
                  : selectedTeamIds.length > 0
                    ? `Table Tents (${selectedTeamIds.length})`
                    : 'Print Table Tents'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--portal-accent-fill)] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-opacity cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={total === 0}
              onClick={() => {
                setDeleteAllConfirmText('');
                setShowDeleteAllModal(true);
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-[var(--portal-danger)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All</span>
            </button>
          </>
        }
      />

      {/* Filter / Search Bar */}
      <div className="p-4 rounded-2xl border border-[var(--portal-hairline)] bg-[var(--portal-surface)] flex flex-col md:flex-row items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 w-full relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-neutral-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team ID, team name, leader email or phone..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary text-xs"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <SelectDropdown
            ariaLabel="Filter by attendance"
            variant="admin"
            value={checkedIn}
            onChange={setCheckedIn}
            className="min-w-[160px]"
            options={[
              { value: '', label: 'All Attendance' },
              { value: 'true', label: 'Checked In Only' },
              { value: 'false', label: 'Pending Check-in' },
            ]}
          />

          <SelectDropdown
            ariaLabel="Filter by email status"
            variant="admin"
            value={emailStatusFilter}
            onChange={setEmailStatusFilter}
            className="min-w-[165px]"
            options={[
              { value: '', label: 'All Email Statuses' },
              { value: 'not_sent', label: 'Not Sent' },
              { value: 'sent', label: 'Sent' },
              { value: 'failed', label: 'Failed' },
            ]}
          />

          <SelectDropdown
            ariaLabel="Filter by payment status"
            variant="admin"
            value={paymentStatusFilter}
            onChange={setPaymentStatusFilter}
            className="min-w-[165px]"
            options={[
              { value: '', label: 'All Payments' },
              { value: 'free', label: 'Free' },
              { value: 'pending', label: 'Payment Pending' },
              { value: 'verified', label: 'Payment Verified' },
              { value: 'rejected', label: 'Payment Rejected' },
            ]}
          />

          <button
            onClick={() => fetchTeams(1)}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold"
          >
            Filter
          </button>
        </div>
      </div>

      {/* Bulk Email Dispatch Bar */}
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
                      Math.round(((bulkProgress.sent + bulkProgress.failed) / Math.max(1, bulkProgress.total)) * 100)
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

      {/* Teams Table */}
      <div className="rounded-xl border border-white/10 bg-[#12121c] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-neutral-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-primary" />
            Loading teams database...
          </div>
        ) : teams.length === 0 ? (
          <div className="p-12 text-center text-neutral-500 border border-dashed border-white/10 rounded-xl m-4">
            No teams match your search filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-neutral-400 bg-white/5">
                  <th className="p-3.5 font-normal w-8">
                    <input
                      type="checkbox"
                      checked={teams.length > 0 && teams.every((t) => selectedTeamIds.includes(t.teamId))}
                      onChange={(e) =>
                        setSelectedTeamIds(
                          e.target.checked ? teams.map((t) => t.teamId) : []
                        )
                      }
                    />
                  </th>
                  <th className="p-3.5 font-normal">Team ID</th>
                  <th className="p-3.5 font-normal">Team Name</th>
                  <th className="p-3.5 font-normal">Track</th>
                  <th className="p-3.5 font-normal">Leader Email</th>
                  <th className="p-3.5 font-normal">Members</th>
                  <th className="p-3.5 font-normal">Check-in Status</th>
                  <th className="p-3.5 font-normal">Payment</th>
                  <th className="p-3.5 font-normal">Email Status</th>
                  <th className="p-3.5 font-normal">Registered</th>
                  <th className="p-3.5 font-normal text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {teams.map((t) => (
                  <tr
                    key={t._id}
                    onClick={() => {
                      setSelectedTeam(t);
                      setScreenshotUrl(null);
                      setRejectReason(t.paymentRejectionReason || '');
                    }}
                    className="hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedTeamIds.includes(t.teamId)}
                        onChange={() => toggleSelectTeam(t.teamId)}
                      />
                    </td>
                    <td className="p-3.5 font-bold text-primary">
                      <div className="flex flex-col gap-0.5">
                        <span>{t.teamId}</span>
                        {t.tableNumber && (
                          <span className="text-[10px] font-mono text-neutral-400 font-normal">
                            Table {t.tableNumber}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 font-medium text-white">{t.teamName}</td>
                    <td className="p-3.5 text-neutral-300">{t.track}</td>
                    <td className="p-3.5 text-neutral-400">
                      <div className="flex items-center gap-1.5">
                        <span>{t.leaderEmail}</span>
                        {t.isGoogleVerified && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] bg-blue-500/20 text-blue-400 border border-blue-500/30 font-mono inline-flex items-center gap-1"
                            title="Verified via Google OAuth"
                          >
                            <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>Google</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 text-neutral-300">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-neutral-500" />
                        {t.members?.length || 0}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.checkedIn
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {t.checkedIn ? 'Checked-In' : 'Pending'}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {t.paymentStatus === 'pending' ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          title={t.paymentRef ? `UTR: ${t.paymentRef}` : undefined}
                        >
                          Pending (INR {t.paymentAmount || 0})
                        </span>
                      ) : t.paymentStatus === 'verified' ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          title={t.paymentRef ? `UTR: ${t.paymentRef}` : undefined}
                        >
                          Verified (INR {t.paymentAmount || 0})
                        </span>
                      ) : t.paymentStatus === 'rejected' ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30"
                          title={t.paymentRejectionReason || undefined}
                        >
                          Rejected
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-neutral-800 text-neutral-400">
                          Free
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      {t.emailStatus === 'sent' ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          title={t.emailSentAt ? `Sent ${new Date(t.emailSentAt).toLocaleString()}` : 'Sent'}
                        >
                          <CheckCircle2 className="w-3 h-3" /> Sent
                        </span>
                      ) : t.emailStatus === 'failed' ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30"
                          title={t.emailLastError || 'Send failed'}
                        >
                          <AlertTriangle className="w-3 h-3" /> Failed
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] bg-neutral-800 text-neutral-400">
                          Not sent
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-neutral-500">
                      {new Date(t.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSingleSend(t.teamId)}
                          disabled={sendingTeamId === t.teamId}
                          className="px-2 py-1 rounded border border-white/10 text-neutral-300 hover:text-primary hover:border-primary/40 text-[10px] inline-flex items-center gap-1 disabled:opacity-40"
                          title={t.emailStatus === 'sent' ? 'Resend Email' : 'Send Confirmation Email'}
                        >
                          <Send className="w-3 h-3" />
                          <span>{t.emailStatus === 'sent' ? 'Resend' : 'Send'}</span>
                        </button>
                        <button
                          onClick={() => {
                            setSelectedTeam(t);
                            setScreenshotUrl(null);
                            setRejectReason(t.paymentRejectionReason || '');
                          }}
                          className="p-1.5 rounded border border-white/10 text-neutral-300 hover:text-white hover:bg-white/10"
                          title="View Members Roster"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <HoldToConfirmButton
                          compact
                          label="Hold"
                          holdingLabel="..."
                          disabled={deleting}
                          onConfirm={() => handleDeleteTeam(t._id, t.teamName)}
                          title="Hold to delete team"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pages > 1 && (
          <div className="p-4 border-t border-white/10 flex items-center justify-between">
            <span className="text-neutral-400 text-xs">
              Page {page} of {pages} ({total} Total Teams)
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchTeams(page - 1)}
                disabled={page <= 1}
                className="p-1.5 rounded-lg border border-white/15 text-neutral-300 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => fetchTeams(page + 1)}
                disabled={page >= pages}
                className="p-1.5 rounded-lg border border-white/15 text-neutral-300 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Team Detail Modal */}
      {selectedTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#12121c] p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <span className="text-[10px] text-primary uppercase font-bold tracking-wider">
                  {selectedTeam.teamId}
                </span>
                <h2 className="text-lg font-bold text-white">{selectedTeam.teamName}</h2>
                <span className="text-xs text-neutral-400">Track: {selectedTeam.track}</span>
              </div>
              <button
                onClick={() => setSelectedTeam(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Check-in info */}
            <div className="p-3.5 rounded-xl border border-white/10 bg-black/40 flex items-center justify-between">
              <div>
                <span className="text-neutral-400 block text-[11px]">Desk Attendance:</span>
                <span className="text-white font-bold">
                  {selectedTeam.checkedIn ? 'Checked-In' : 'Pending Arrival'}
                </span>
                {selectedTeam.checkedInAt && (
                  <span className="text-[10px] text-neutral-500 block">
                    At {new Date(selectedTeam.checkedInAt).toLocaleString()}
                    {selectedTeam.checkedInBy?.name ? ` by ${selectedTeam.checkedInBy.name}` : ''}
                  </span>
                )}
              </div>
              <span className="text-xs text-neutral-400">
                Registered: {new Date(selectedTeam.createdAt).toLocaleDateString()}
              </span>
            </div>

            {/* Payment Verification Panel (Paid Registrations) */}
            {(selectedTeam.paymentStatus && selectedTeam.paymentStatus !== 'free') && (
              <div className="p-4 rounded-xl border border-white/10 bg-black/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-neutral-400 block text-[11px]">Payment Status:</span>
                    <span className="text-white font-bold uppercase">
                      {selectedTeam.paymentStatus}: INR {selectedTeam.paymentAmount || 0}
                    </span>
                    {selectedTeam.paymentRef && (
                      <div className="text-[11px] text-primary mt-0.5">
                        UTR: <code className="select-all">{selectedTeam.paymentRef}</code>
                      </div>
                    )}
                    {selectedTeam.paymentVerifiedBy?.name && (
                      <div className="text-[10px] text-neutral-400">
                        Reviewed by: {selectedTeam.paymentVerifiedBy.name}
                      </div>
                    )}
                  </div>
                  {selectedTeam.paymentScreenshotId && (
                    <button
                      type="button"
                      disabled={screenshotLoading}
                      onClick={() => loadPaymentScreenshot(selectedTeam._id)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold"
                    >
                      {screenshotLoading ? 'Loading...' : 'View Payment Screenshot'}
                    </button>
                  )}
                </div>

                {screenshotUrl && (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={screenshotUrl}
                      alt="Payment Screenshot"
                      className="max-h-64 rounded-lg border border-white/15 object-contain bg-black"
                    />
                    <a
                      href={screenshotUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[11px] text-primary underline"
                    >
                      Open signed image in new tab
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  {selectedTeam.paymentStatus !== 'verified' && (
                    <button
                      type="button"
                      disabled={paymentActionLoading}
                      onClick={() => handlePaymentAction(selectedTeam._id, 'verify')}
                      className="px-3.5 py-2 rounded-lg bg-emerald-500 text-black font-bold hover:opacity-90 disabled:opacity-40"
                    >
                      {paymentActionLoading ? 'Working...' : 'Verify & Send Ticket'}
                    </button>
                  )}
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Rejection reason (if rejecting)"
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-white text-xs"
                  />
                  {selectedTeam.paymentStatus !== 'rejected' && (
                    <button
                      type="button"
                      disabled={paymentActionLoading}
                      onClick={() => handlePaymentAction(selectedTeam._id, 'reject', rejectReason)}
                      className="px-3.5 py-2 rounded-lg bg-red-500/20 text-red-300 border border-red-500/30 font-bold hover:bg-red-500/30 disabled:opacity-40"
                    >
                      Reject Payment
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Member List */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                Full Member Rosters
              </h3>
              <div className="border border-white/10 rounded-xl overflow-hidden bg-black/20">
                <ScrollFadeList className="max-h-72 divide-y divide-white/5">
                  {selectedTeam.members?.map((m: any, idx: number) => (
                    <div key={idx} className="p-3.5 flex items-start justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{m.name}</span>
                          {m.isLeader && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                              Leader
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded ${
                              m.present ? 'bg-emerald-500/20 text-emerald-400' : 'bg-neutral-800 text-neutral-500'
                            }`}
                          >
                            {m.present ? 'Present' : 'Absent'}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-400 mt-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Mail className="w-3 h-3 text-neutral-500 shrink-0" aria-hidden="true" />
                            <span>{m.email}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-neutral-500">Phone:</span>
                            <span>{m.phone}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Building2 className="w-3 h-3 text-neutral-500 shrink-0" aria-hidden="true" />
                            <span>
                              {m.college} / {m.department} (Year {m.year})
                              {m.registerNumber ? ` / Reg: ${m.registerNumber}` : ''}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </ScrollFadeList>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-white/10">
              <HoldToConfirmButton
                label="Hold to Delete Team"
                holdingLabel="Keep Holding to Confirm..."
                disabled={deleting}
                onConfirm={() => handleDeleteTeam(selectedTeam._id, selectedTeam.teamName)}
              />
              <button
                type="button"
                onClick={() => setSelectedTeam(null)}
                className="px-4 py-2 rounded-lg bg-white/10 text-white font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Registrations Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#12121c] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h2 className="text-base font-bold text-white">
                  Delete All Registrations?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              This will permanently delete all <strong className="text-white">{total}</strong>{' '}
              registered team(s), their member rosters, check-in records, and issued certificates
              for this edition. This action cannot be undone.
            </p>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-neutral-400 mb-1.5">
                Type <span className="text-red-300 font-bold">DELETE ALL</span> to confirm
              </label>
              <input
                type="text"
                value={deleteAllConfirmText}
                onChange={(e) => setDeleteAllConfirmText(e.target.value)}
                placeholder="DELETE ALL"
                className="w-full px-3 py-2 rounded-lg bg-black/50 border border-red-500/30 text-white text-xs font-mono focus:outline-none focus:border-red-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-neutral-300 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAll || deleteAllConfirmText.trim() !== 'DELETE ALL'}
                onClick={handleDeleteAllTeams}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deletingAll ? 'Deleting...' : `Delete All (${total})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
