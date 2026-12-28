'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  QrCode,
  Loader2,
  Phone,
  Mail,
  GraduationCap,
  Building,
  Layers,
  X,
  Copy,
  Check,
  CreditCard,
  Send,
  Image as ImageIcon,
  ZoomIn,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import SelectDropdown from '@/components/shared/SelectDropdown';

interface Member {
  _id?: string;
  name: string;
  college: string;
  department: string;
  year: string;
  isLeader: boolean;
  present?: boolean;
  phone: string;
  email?: string;
  registerNumber?: string;
}

interface TeamItem {
  _id: string;
  teamId: string;
  teamName: string;
  track: string;
  checkedIn: boolean;
  checkedInAt?: string;
  checkedInBy?: { name: string } | null;
  paymentStatus?: 'free' | 'pending' | 'verified' | 'rejected';
  paymentAmount?: number;
  paymentRef?: string | null;
  paymentScreenshotId?: string | null;
  paymentRejectionReason?: string | null;
  paymentVerifiedBy?: { name?: string; at?: string } | null;
  emailStatus?: 'not_sent' | 'queued' | 'sent' | 'failed';
  emailSentAt?: string | null;
  emailLastError?: string | null;
  members: Member[];
}

interface TrackStat {
  title: string;
  teamCount: number;
  participantCount: number;
}

function OrganizerTeamsContent() {
  const searchParams = useSearchParams();
  const initialPayment = (searchParams.get('paymentStatus') || 'all') as
    | 'all'
    | 'pending'
    | 'verified'
    | 'rejected'
    | 'free';
  const initialTrack = searchParams.get('track') || 'all';

  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [trackStats, setTrackStats] = useState<TrackStat[]>([]);
  const [overallTeamsCount, setOverallTeamsCount] = useState(0);
  const [selectedTrack, setSelectedTrack] = useState<string>(initialTrack);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'checkedIn' | 'pending'>('all');
  const [paymentFilter, setPaymentFilter] = useState<
    'all' | 'pending' | 'verified' | 'rejected' | 'free'
  >(initialPayment);
  const [canManagePayments, setCanManagePayments] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Selected team for Master-Detail inspector
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [screenshotUrls, setScreenshotUrls] = useState<Record<string, string>>({});
  const [loadingShotId, setLoadingShotId] = useState<string | null>(null);
  const [zoomedShotUrl, setZoomedShotUrl] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const paramPay = searchParams.get('paymentStatus');
    const nextPay =
      paramPay && ['all', 'pending', 'verified', 'rejected', 'free'].includes(paramPay)
        ? (paramPay as 'all' | 'pending' | 'verified' | 'rejected' | 'free')
        : 'all';
    setPaymentFilter(nextPay);

    const paramTrack = searchParams.get('track');
    setSelectedTrack(paramTrack || 'all');
    setPage(1);
  }, [searchParams]);

  const prevOverallCountRef = useRef<number | null>(null);

  const fetchTeams = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const query = new URLSearchParams({
        search,
        status,
        paymentStatus: paymentFilter,
        track: selectedTrack,
        page: page.toString(),
        limit: '15',
      });
      const res = await fetch(`/api/organizer/teams?${query.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Failed to load teams');
      }
      const data = await res.json();
      const loaded: TeamItem[] = data.teams || [];
      const nextOverall = data.overallTeamsCount ?? data.pagination?.total ?? 0;

      if (
        silent &&
        prevOverallCountRef.current !== null &&
        nextOverall > prevOverallCountRef.current
      ) {
        const diff = nextOverall - prevOverallCountRef.current;
        toast.info(
          `${diff} new team registration${diff === 1 ? '' : 's'} received`
        );
      }
      prevOverallCountRef.current = nextOverall;

      setTeams(loaded);
      setTrackStats(data.trackStats || []);
      setOverallTeamsCount(nextOverall);
      setCanManagePayments(Boolean(data.permissions?.managePayments));
      setTotalPages(data.pagination?.pages || 1);
      setTotalCount(data.pagination?.total || 0);

      setSelectedTeamId((prev) => {
        if (prev && loaded.some((t) => t._id === prev)) return prev;
        return loaded[0]?._id || null;
      });
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, status, paymentFilter, selectedTrack, page]);

  const { liveEnabled, toggleLive, isSyncing, updatedLabel, triggerRefresh } =
    useLiveRefresh({
      onRefresh: () => fetchTeams(true),
      intervalMs: 10_000,
    });

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTeams(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchTeams]);

  const selectedTeam = teams.find((t) => t._id === selectedTeamId) || null;

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`${label} copied`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.error(`Failed to copy ${label}`);
    }
  };

  const handleViewScreenshot = async (teamMongoId: string) => {
    setLoadingShotId(teamMongoId);
    try {
      const res = await fetch(`/api/organizer/teams/${teamMongoId}/screenshot`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to load payment screenshot');
        return;
      }
      setScreenshotUrls((prev) => ({ ...prev, [teamMongoId]: data.url }));
    } catch {
      toast.error('Network error loading payment screenshot');
    } finally {
      setLoadingShotId(null);
    }
  };

  const handlePaymentDecision = async (teamMongoId: string, action: 'verify' | 'reject') => {
    setBusyTeamId(teamMongoId);
    try {
      const res = await fetch(`/api/organizer/teams/${teamMongoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(action === 'reject'
            ? { reason: rejectReasons[teamMongoId]?.trim() || 'Payment verification failed' }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || `Failed to ${action} payment`);
        return;
      }
      if (data.emailWarning) {
        toast.warning(data.emailWarning);
      } else {
        toast.success(action === 'verify' ? 'Payment verified!' : 'Payment rejected.');
      }
      fetchTeams();
    } catch {
      toast.error(`Network error during payment ${action}`);
    } finally {
      setBusyTeamId(null);
    }
  };

  const handleSendConfirmationEmail = async (teamMongoId: string) => {
    setBusyTeamId(teamMongoId);
    try {
      const res = await fetch(`/api/organizer/teams/${teamMongoId}/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateKey: 'confirmation' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to send confirmation email');
        return;
      }
      toast.success(data.message || 'Confirmation email sent');
      fetchTeams();
    } catch {
      toast.error('Network error sending confirmation email');
    } finally {
      setBusyTeamId(null);
    }
  };

  const handleTrackClick = (title: string) => {
    setPage(1);
    setSelectedTrack((prev) => (prev === title ? 'all' : title));
  };

  const renderPaymentBadge = (t: TeamItem) => {
    const st = t.paymentStatus || 'free';
    if (st === 'verified') {
      return (
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Verified {t.paymentAmount ? `(INR ${t.paymentAmount})` : ''}
        </span>
      );
    }
    if (st === 'pending') {
      return (
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
          Pending {t.paymentAmount ? `(INR ${t.paymentAmount})` : ''}
        </span>
      );
    }
    if (st === 'rejected') {
      return (
        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
          Rejected
        </span>
      );
    }
    return (
      <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/10">
        Free
      </span>
    );
  };

  const renderInspectorContent = (team: TeamItem) => {
    const isBusy = busyTeamId === team._id;
    const shotUrl = screenshotUrls[team._id];

    return (
      <div className="space-y-5">
        {/* Inspector Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md font-mono font-bold text-xs bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {team.teamId}
              </span>
              {canManagePayments && renderPaymentBadge(team)}
            </div>
            <h2 className="text-lg font-bold text-white mt-2 break-words">{team.teamName}</h2>
            <p className="text-xs text-slate-400 mt-0.5">Track: {team.track}</p>
          </div>

          <Link
            href={`/checkin?manual=${team.teamId}&from=/organizer/teams`}
            className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5 transition"
          >
            <QrCode className="w-4 h-4" />
            <span>{team.checkedIn ? 'Check-In' : 'Check In'}</span>
          </Link>
        </div>

        {/* Attendance Summary */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs">
          <span className="text-slate-400">Desk Attendance</span>
          {team.checkedIn ? (
            <span className="text-emerald-300 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Checked In
              {team.checkedInAt ? ` (${new Date(team.checkedInAt).toLocaleTimeString()})` : ''}
            </span>
          ) : (
            <span className="text-amber-300 font-medium flex items-center gap-1.5">
              <Clock className="w-4 h-4" /> Pending Arrival
            </span>
          )}
        </div>

        {/* Payment & Email Controls (Manage Payments Permission) */}
        {canManagePayments && (
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <CreditCard className="w-4 h-4 text-cyan-400" />
                <span>Payment &amp; Ticket Email</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Email: {team.emailStatus || 'not_sent'}
              </span>
            </div>

            {team.paymentRef && (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black/30 border border-white/10">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-slate-400 uppercase">UTR Reference</div>
                  <div className="text-xs font-mono text-cyan-300 truncate">{team.paymentRef}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`utr-${team._id}`, team.paymentRef!, 'UTR')}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedKey === `utr-${team._id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copy</span>
                </button>
              </div>
            )}

            {team.paymentRejectionReason && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                Rejection reason: {team.paymentRejectionReason}
              </div>
            )}

            {team.paymentVerifiedBy?.name && (
              <div className="text-[11px] text-slate-400">
                Reviewed by {team.paymentVerifiedBy.name}
                {team.paymentVerifiedBy.at
                  ? ` on ${new Date(team.paymentVerifiedBy.at).toLocaleString()}`
                  : ''}
              </div>
            )}

            {/* Screenshot Viewer */}
            {team.paymentScreenshotId && (
              <div className="space-y-2">
                {!shotUrl ? (
                  <button
                    type="button"
                    disabled={loadingShotId === team._id}
                    onClick={() => handleViewScreenshot(team._id)}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                    <span>
                      {loadingShotId === team._id
                        ? 'Loading Signed Screenshot...'
                        : 'View Payment Screenshot'}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div
                      onClick={() => setZoomedShotUrl(shotUrl)}
                      className="relative group rounded-xl overflow-hidden border border-white/15 bg-black cursor-zoom-in"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={shotUrl}
                        alt="Payment Screenshot"
                        className="w-full max-h-64 object-contain"
                      />
                      <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-[11px] text-white flex items-center gap-1 opacity-90">
                        <ZoomIn className="w-3.5 h-3.5" /> Zoom
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            {(team.paymentStatus === 'pending' || team.paymentStatus === 'rejected') && (
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handlePaymentDecision(team._id, 'verify')}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isBusy ? 'Processing...' : 'Verify Payment & Send Ticket'}</span>
                </button>

                {team.paymentStatus === 'pending' && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rejectReasons[team._id] || ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [team._id]: e.target.value }))
                      }
                      placeholder="Reason for rejection..."
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-400"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handlePaymentDecision(team._id, 'reject')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      Reject Pending
                    </button>
                  </div>
                )}
              </div>
            )}

            {(team.paymentStatus === 'free' ||
              team.paymentStatus === 'verified' ||
              !team.paymentStatus) && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSendConfirmationEmail(team._id)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isBusy ? 'Sending...' : 'Send Confirmation Email'}</span>
              </button>
            )}
          </div>
        )}

        {/* Member Roster */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Team Members ({team.members.length})
          </div>
          <div className="space-y-2.5">
            {team.members.map((m, idx) => (
              <div
                key={m._id || idx}
                className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{m.name}</span>
                  {m.isLeader && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      Leader
                    </span>
                  )}
                </div>
                <div className="text-slate-400 flex items-center gap-2">
                  <Building className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">
                    {m.college} ({m.department})
                  </span>
                </div>
                <div className="text-slate-400 flex items-center gap-2">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    Year {m.year}
                    {m.registerNumber ? ` (Reg: ${m.registerNumber})` : ''}
                  </span>
                </div>
                <div className="text-slate-300 flex items-center gap-2 font-mono">
                  <Phone className="w-3.5 h-3.5 text-cyan-400/70 shrink-0" />
                  <span>{m.phone}</span>
                </div>
                {m.email && (
                  <div className="text-slate-300 flex items-center gap-2 font-mono">
                    <Mail className="w-3.5 h-3.5 text-cyan-400/70 shrink-0" />
                    <span className="truncate">{m.email}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Participant Roster</h1>
          <p className="text-xs text-slate-400 mt-1">
            Select a team on the left to inspect members, payment proof, and check-in status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={toggleLive}
            className={`px-3 py-2 rounded-xl border font-mono text-xs flex items-center gap-2 transition cursor-pointer ${
              liveEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-white/10 bg-[#0b0e17] text-slate-400 hover:text-white'
            }`}
            title={liveEnabled ? 'Click to pause auto-refresh' : 'Click to resume auto-refresh'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveEnabled ? 'bg-emerald-400 motion-safe:animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span>{liveEnabled ? `Live (${updatedLabel})` : 'Paused'}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerRefresh()}
            disabled={isSyncing}
            className="p-2 rounded-xl border border-white/10 bg-[#0b0e17] text-slate-300 hover:text-white hover:border-cyan-400/50 transition disabled:opacity-50 cursor-pointer"
            title="Refresh roster now"
            aria-label="Refresh roster now"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-cyan-400' : ''}`} />
          </button>
          <div className="text-xs font-mono text-slate-300 bg-[#0b0e17] px-3.5 py-2 rounded-xl border border-white/10">
            Showing <span className="text-white font-bold">{teams.length}</span> of{' '}
            <span className="text-cyan-400 font-bold">{totalCount}</span> teams
          </div>
        </div>
      </div>

      {/* Track Filter Chips */}
      {trackStats.length > 0 && (
        <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-400 uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>Tracks</span>
            </div>
            {selectedTrack !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTrack('all');
                  setPage(1);
                }}
                className="text-xs font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Track</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedTrack('all');
                setPage(1);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                selectedTrack === 'all'
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              All ({overallTeamsCount})
            </button>
            {trackStats.map((tr) => {
              const isSelected = selectedTrack === tr.title;
              return (
                <button
                  key={tr.title}
                  type="button"
                  onClick={() => handleTrackClick(tr.title)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {tr.title} ({tr.teamCount})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder={
              canManagePayments
                ? 'Search Team ID, team name, member, UTR, or leader email...'
                : 'Search Team ID, team name, or member name...'
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[44px] pl-10 pr-3 py-2 bg-black/30 border border-white/10 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'checkedIn'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                status === s
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {s === 'all' ? 'All Attendance' : s === 'pending' ? 'Not Checked In' : 'Checked In'}
            </button>
          ))}

          {canManagePayments && (
            <SelectDropdown
              variant="organizer"
              ariaLabel="Filter by payment status"
              className="min-w-[175px]"
              value={paymentFilter}
              onChange={(val) => {
                setPaymentFilter(val as typeof paymentFilter);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Payments' },
                { value: 'pending', label: 'Payment Pending' },
                { value: 'verified', label: 'Payment Verified' },
                { value: 'rejected', label: 'Payment Rejected' },
                { value: 'free', label: 'Free' },
              ]}
            />
          )}
        </div>
      </div>

      {/* Master-Detail Split View */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mb-2" />
          <span className="text-xs font-mono">Loading teams...</span>
        </div>
      ) : teams.length === 0 ? (
        <div className="py-16 text-center bg-[#0b0e17] border border-dashed border-white/15 rounded-2xl">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-400">No matching teams found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Team List */}
          <div className="lg:col-span-7 space-y-2.5">
            {teams.map((t) => {
              const isSelected = t._id === selectedTeamId;
              const leader = t.members.find((m) => m.isLeader) || t.members[0];

              return (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => {
                    setSelectedTeamId(t._id);
                    setMobileDrawerOpen(true);
                  }}
                  className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-white/[0.07] border-cyan-400/60'
                      : 'bg-[#0b0e17] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                        {t.teamId}
                      </span>
                      <span className="font-semibold text-sm text-white truncate">
                        {t.teamName}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                      <span>Lead: {leader?.name}</span>
                      <span>•</span>
                      <span>{t.members.length} members</span>
                      <span>•</span>
                      <span className="text-slate-400">{t.track}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManagePayments && renderPaymentBadge(t)}
                    <span
                      className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${
                        t.checkedIn
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-white/[0.04] text-slate-400 border-white/10'
                      }`}
                    >
                      {t.checkedIn ? 'Checked In' : 'Not Arrived'}
                    </span>
                  </div>
                </button>
              );
            })}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-white/10 text-xs font-mono text-slate-400">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0b0e17] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0b0e17] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Pane (Desktop Sticky Inspector) */}
          <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-6 bg-[#0b0e17] border border-white/10 rounded-2xl p-5 max-h-[calc(100vh-4rem)] overflow-y-auto">
            {selectedTeam ? (
              renderInspectorContent(selectedTeam)
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">
                Select a team from the roster to inspect its details.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Detail Sheet */}
      {mobileDrawerOpen && selectedTeam && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-h-[92vh] bg-[#0b0e17] border-t sm:border border-white/15 rounded-t-2xl sm:rounded-2xl p-5 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-mono text-slate-400 uppercase">Team Inspector</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 text-slate-200"
                aria-label="Close team inspector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderInspectorContent(selectedTeam)}
          </div>
        </div>
      )}

      {/* Screenshot Lightbox */}
      {zoomedShotUrl && (
        <div
          onClick={() => setZoomedShotUrl(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setZoomedShotUrl(null)}
            aria-label="Close screenshot preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedShotUrl}
            alt="Zoomed Payment Screenshot"
            className="max-w-full max-h-[90vh] object-contain rounded-xl border border-white/20"
          />
        </div>
      )}
    </div>
  );
}

export default function OrganizerTeamsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mb-2" />
          <span className="text-xs font-mono">Loading teams...</span>
        </div>
      }
    >
      <OrganizerTeamsContent />
    </Suspense>
  );
}
