'use client';

import { Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Download,
  Trash2,
  Eye,
  RefreshCw,
  Users,
  ChevronLeft,
  ChevronRight,
  Send,
  Check,
  Printer,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import HoldToConfirmButton from '@/components/shared/HoldToConfirmButton';
import SelectDropdown from '@/components/shared/SelectDropdown';
import { generateTableTentsPdf } from '@/lib/tableTentsPdf';
import { PortalPageHeader } from '@/components/portal/PortalPrimitives';
import TeamDetailModal, {
  PaymentBadge,
  EmailBadge,
  type RegistrationTeam,
} from '@/components/admin/registrations/TeamDetailModal';
import {
  BulkEmailDispatchBar,
  DeleteAllTeamsModal,
} from '@/components/admin/registrations/RegistrationsBulkModals';

const ATTENDANCE_OPTIONS = [
  { value: '', label: 'All Attendance' }, { value: 'true', label: 'Checked In Only' }, { value: 'false', label: 'Pending Check-in' },
];
const EMAIL_STATUS_OPTIONS = [
  { value: '', label: 'All Email Statuses' }, { value: 'not_sent', label: 'Not Sent' }, { value: 'sent', label: 'Sent' }, { value: 'failed', label: 'Failed' },
];
const PAYMENT_STATUS_OPTIONS = [
  { value: '', label: 'All Payments' }, { value: 'free', label: 'Free' }, { value: 'pending', label: 'Payment Pending' }, { value: 'verified', label: 'Payment Verified' }, { value: 'rejected', label: 'Payment Rejected' },
];

function RegistrationsPageContent() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [teams, setTeams] = useState<RegistrationTeam[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [checkedIn, setCheckedIn] = useState('');
  const [emailStatusFilter, setEmailStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [printingTents, setPrintingTents] = useState(false);
  const [assigningTables, setAssigningTables] = useState(false);

  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [sendingTeamId, setSendingTeamId] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<RegistrationTeam | null>(null);
  const [deleting, setDeleting] = useState(false);

  const prevTotalRef = useRef<number | null>(null);
  const searchRef = useRef(search);

  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  const fetchTeams = useCallback(
    async (targetPage = 1, opts?: { silent?: boolean; searchQuery?: string }) => {
      const silent = Boolean(opts?.silent);
      const activeSearch = (opts?.searchQuery ?? searchRef.current).trim();
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(targetPage), limit: '15' });
        if (eventId) params.set('event', eventId);
        if (activeSearch) params.set('search', activeSearch);
        if (checkedIn) params.set('checkedIn', checkedIn);
        if (emailStatusFilter) params.set('emailStatus', emailStatusFilter);
        if (paymentStatusFilter) params.set('paymentStatus', paymentStatusFilter);

        const res = await fetch(`/api/admin/teams?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) return;

        const data = await res.json();
        const nextTeams: RegistrationTeam[] = data.teams || [];
        const nextTotal = data.total || 0;
        const isUnfiltered =
          !activeSearch && !checkedIn && !emailStatusFilter && !paymentStatusFilter;

        if (silent && prevTotalRef.current !== null && nextTotal > prevTotalRef.current && isUnfiltered) {
          const diff = nextTotal - prevTotalRef.current;
          toast.info(`${diff} new team registration${diff === 1 ? '' : 's'} received`);
        }
        if (isUnfiltered) prevTotalRef.current = nextTotal;

        setTeams(nextTeams);
        setTotal(nextTotal);
        setPage(data.page || 1);
        setPages(data.pages || 1);
        setSelectedTeam((prev) =>
          prev ? nextTeams.find((t) => t._id === prev._id) || prev : null
        );
      } catch {
        if (!silent) toast.error('Failed to load teams');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId, checkedIn, emailStatusFilter, paymentStatusFilter]
  );

  const { liveEnabled, toggleLive, isSyncing, updatedLabel, triggerRefresh } = useLiveRefresh({
    onRefresh: () => fetchTeams(page, { silent: true }),
    intervalMs: 10_000,
  });

  useEffect(() => {
    setSelectedTeamIds([]);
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
        body: JSON.stringify({ teamId, templateKey: 'confirmation', eventId: eventId || undefined }),
      });
      const data = await res.json();
      if (!res.ok) toast.error(data.error || 'Failed to send email');
      else toast.success(data.message || `Email sent to ${teamId}`);
      fetchTeams(page);
    } catch {
      toast.error('Network error sending email');
    } finally {
      setSendingTeamId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedTeamIds([]);
    fetchTeams(1, { searchQuery: search });
  };

  const handleExportCsv = () => {
    window.location.href = eventId
      ? `/api/admin/teams/export?event=${eventId}`
      : '/api/admin/teams/export';
    toast.success('Downloading CSV export...');
  };

  const handleDeleteTeam = async (id: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/teams/${id}`, { method: 'DELETE' });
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

  const handleAutoAssignTables = async () => {
    setAssigningTables(true);
    try {
      const res = await fetch('/api/admin/teams/assign-tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: eventId || undefined, onlyUnassigned: true }),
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
        const brandingUrl = eventId
          ? `/api/admin/events/${encodeURIComponent(eventId)}`
          : '/api/public/site';
        const siteRes = await fetch(brandingUrl, { cache: 'no-store' });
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
              <span className={`w-2 h-2 rounded-full ${liveEnabled ? 'bg-emerald-400' : 'bg-[var(--portal-label-2)]'}`} />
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
              onClick={() => setShowDeleteAllModal(true)}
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
          <SelectDropdown ariaLabel="Filter by attendance" variant="admin" value={checkedIn} onChange={setCheckedIn} className="min-w-[160px]" options={ATTENDANCE_OPTIONS} />
          <SelectDropdown ariaLabel="Filter by email status" variant="admin" value={emailStatusFilter} onChange={setEmailStatusFilter} className="min-w-[165px]" options={EMAIL_STATUS_OPTIONS} />
          <SelectDropdown ariaLabel="Filter by payment status" variant="admin" value={paymentStatusFilter} onChange={setPaymentStatusFilter} className="min-w-[165px]" options={PAYMENT_STATUS_OPTIONS} />
          <button
            type="button"
            onClick={() => {
              setSelectedTeamIds([]);
              fetchTeams(1);
            }}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold"
          >
            Filter
          </button>
        </div>
      </div>

      {/* Bulk Email Dispatch Bar */}
      <BulkEmailDispatchBar
        eventId={eventId}
        selectedTeamIds={selectedTeamIds}
        onClearSelection={() => setSelectedTeamIds([])}
        onComplete={() => fetchTeams(page)}
      />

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
                      onChange={(e) => setSelectedTeamIds(e.target.checked ? teams.map((t) => t.teamId) : [])}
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
                    onClick={() => setSelectedTeam(t)}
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
                    <td className="p-3.5"><PaymentBadge team={t} /></td>
                    <td className="p-3.5"><EmailBadge team={t} /></td>
                    <td className="p-3.5 text-neutral-500">{new Date(t.createdAt).toLocaleDateString()}</td>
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
                          type="button"
                          onClick={() => setSelectedTeam(t)}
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
                          onConfirm={() => handleDeleteTeam(t._id)}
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
                type="button"
                onClick={() => {
                  setSelectedTeamIds([]);
                  fetchTeams(page - 1);
                }}
                disabled={page <= 1}
                className="p-1.5 rounded-lg border border-white/15 text-neutral-300 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedTeamIds([]);
                  fetchTeams(page + 1);
                }}
                disabled={page >= pages}
                className="p-1.5 rounded-lg border border-white/15 text-neutral-300 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <TeamDetailModal
        team={selectedTeam}
        deleting={deleting}
        sendingTeamId={sendingTeamId}
        onClose={() => setSelectedTeam(null)}
        onDeleteTeam={handleDeleteTeam}
        onSingleSend={handleSingleSend}
        onTeamUpdated={(updatedTeam) => setSelectedTeam(updatedTeam)}
        onRefresh={() => fetchTeams(page)}
      />

      <DeleteAllTeamsModal
        open={showDeleteAllModal}
        total={total}
        eventId={eventId}
        onClose={() => setShowDeleteAllModal(false)}
        onDeleted={() => {
          setShowDeleteAllModal(false);
          setSelectedTeam(null);
          fetchTeams(1);
        }}
      />
    </div>
  );
}

export default function RegistrationsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-neutral-400 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-primary" />
          Loading registrations...
        </div>
      }
    >
      <RegistrationsPageContent />
    </Suspense>
  );
}
