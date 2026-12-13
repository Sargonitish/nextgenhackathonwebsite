'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  QrCode,
  ShieldAlert,
  Loader2,
  Phone,
  Mail,
  GraduationCap,
  Building,
  ArrowRight,
  Layers,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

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

export default function OrganizerTeamsPage() {
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [trackStats, setTrackStats] = useState<TrackStat[]>([]);
  const [overallTeamsCount, setOverallTeamsCount] = useState(0);
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'checkedIn' | 'pending'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'verified' | 'rejected' | 'free'>('all');
  const [canManagePayments, setCanManagePayments] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [screenshotUrls, setScreenshotUrls] = useState<Record<string, string>>({});
  const [loadingShotId, setLoadingShotId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);

  const fetchTeams = useCallback(async () => {
    try {
      setLoading(true);
      const query = new URLSearchParams({
        search,
        status,
        paymentStatus: paymentFilter,
        track: selectedTrack,
        page: page.toString(),
        limit: '15',
      });
      const res = await fetch(`/api/organizer/teams?${query.toString()}`);
      if (!res.ok) {
        throw new Error('Failed to load teams');
      }
      const data = await res.json();
      setTeams(data.teams || []);
      setTrackStats(data.trackStats || []);
      setOverallTeamsCount(data.overallTeamsCount ?? data.pagination?.total ?? 0);
      setCanManagePayments(Boolean(data.permissions?.managePayments));
      setTotalPages(data.pagination?.pages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [search, status, paymentFilter, selectedTrack, page]);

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

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTeams();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchTeams]);

  const handleTrackToggle = (trackTitle: string) => {
    setSelectedTrack((prev) => (prev === trackTitle ? 'all' : trackTitle));
    setPage(1);
  };

  const toggleExpand = (id: string) => {
    setExpandedTeamId(expandedTeamId === id ? null : id);
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-mono tracking-tight text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-cyan-400" />
            Participant Roster
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Desk lookup with privacy-masked contacts ({totalCount} total teams)
          </p>
        </div>

        <Link
          href="/checkin?from=/organizer/teams"
          className="self-start sm:self-center px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-mono font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition"
        >
          <QrCode className="w-4 h-4" /> Open Desk Scanner
        </Link>
      </div>

      {/* Clickable Tracks Overview & Filter Strip */}
      {trackStats.length > 0 && (
        <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Filter by Innovation Track</span>
            </div>
            {selectedTrack !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTrack('all');
                  setPage(1);
                }}
                className="text-xs font-mono text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear track filter</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedTrack('all');
                setPage(1);
              }}
              className={`text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                selectedTrack === 'all'
                  ? 'bg-cyan-500/15 border-cyan-400/60 text-white shadow-sm shadow-cyan-500/10'
                  : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold truncate">All Tracks</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Show all registered teams
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0 ${
                  selectedTrack === 'all'
                    ? 'bg-cyan-400/20 text-cyan-300'
                    : 'bg-slate-900 text-slate-400'
                }`}
              >
                {overallTeamsCount}
              </span>
            </button>

            {trackStats.map((t) => {
              const isSelected = selectedTrack === t.title;
              return (
                <button
                  key={t.title}
                  type="button"
                  onClick={() => handleTrackToggle(t.title)}
                  aria-pressed={isSelected}
                  className={`text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-white shadow-sm shadow-cyan-500/10'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {t.participantCount} {t.participantCount === 1 ? 'participant' : 'participants'}
                      {isSelected ? ' • Click to show all' : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0 ${
                      isSelected
                        ? 'bg-cyan-400/20 text-cyan-300'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {t.teamCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by Team ID (e.g. HACKX-0001), team name, or member name..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'pending', 'checkedIn'] as const).map((s) => (
            <button
              key={s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-mono capitalize transition ${
                status === s
                  ? 'bg-cyan-500/10 border border-cyan-500/40 text-cyan-300'
                  : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {s === 'all' && 'All'}
              {s === 'pending' && '⏳ Pending'}
              {s === 'checkedIn' && '✅ Checked-In'}
            </button>
          ))}
          {canManagePayments && (
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value as any);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg text-xs font-mono bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Payments</option>
              <option value="pending">Payment Pending</option>
              <option value="verified">Payment Verified</option>
              <option value="rejected">Payment Rejected</option>
              <option value="free">Free</option>
            </select>
          )}
        </div>
      </div>

      {/* Teams List */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400 mb-2" />
          <span className="text-xs font-mono">Loading participants...</span>
        </div>
      ) : teams.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/20 border border-dashed border-slate-800 rounded-2xl">
          <Users className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-400 font-mono">No matching teams found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {teams.map((t) => {
            const isExpanded = expandedTeamId === t._id;
            const leader = t.members.find((m) => m.isLeader) || t.members[0];

            return (
              <div
                key={t._id}
                className="bg-[#0b101d] border border-slate-800/80 rounded-xl overflow-hidden hover:border-slate-700 transition"
              >
                {/* Team Card Summary Header */}
                <div
                  onClick={() => toggleExpand(t._id)}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded font-mono font-bold text-xs bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                          {t.teamId}
                        </span>
                        <h3 className="font-bold text-slate-100 text-sm">{t.teamName}</h3>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <span>Lead: <strong className="text-slate-300">{leader?.name}</strong></span>
                        <span>•</span>
                        <span>{t.members.length} members</span>
                        <span>•</span>
                        <span className="text-slate-500 font-mono">Track: {t.track}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
                    {canManagePayments && (
                      <span
                        className={`text-[10px] font-mono px-2.5 py-1 rounded-full uppercase tracking-wider font-semibold ${
                          t.paymentStatus === 'verified'
                            ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                            : t.paymentStatus === 'pending'
                              ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                              : t.paymentStatus === 'rejected'
                                ? 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {t.paymentStatus && t.paymentStatus !== 'free'
                          ? `${t.paymentStatus} (INR ${t.paymentAmount || 0})`
                          : 'Free'}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-mono px-2.5 py-1 rounded-full uppercase tracking-wider font-semibold ${
                        t.checkedIn
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {t.checkedIn ? '✅ Checked In' : '⏳ Pending'}
                    </span>

                    <button
                      type="button"
                      className="p-1 rounded bg-slate-900 text-slate-400 hover:text-slate-200"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="p-4 pt-0 border-t border-slate-800/60 bg-slate-950/40 space-y-4">
                    {t.checkedIn && (
                      <div className="mt-3 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-lg flex items-center justify-between">
                        <span>
                          Checked in at{' '}
                          {t.checkedInAt
                            ? new Date(t.checkedInAt).toLocaleTimeString()
                            : 'N/A'}{' '}
                          {t.checkedInBy ? `by ${t.checkedInBy.name}` : ''}
                        </span>
                      </div>
                    )}

                    <div className="mt-3">
                      <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-2">
                        Registered Team Members
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {t.members.map((m, idx) => (
                          <div
                            key={m._id || idx}
                            className="bg-[#0b101d] border border-slate-800/80 rounded-lg p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-200">
                                {m.name}
                              </span>
                              {m.isLeader && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                                  Leader
                                </span>
                              )}
                            </div>
                            <div className="text-slate-400 flex items-center gap-1.5">
                              <Building className="w-3.5 h-3.5 text-slate-500" />
                              <span>{m.college} ({m.department})</span>
                            </div>
                            <div className="text-slate-400 flex items-center gap-1.5">
                              <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
                              <span>Year: {m.year} {(m as any).registerNumber ? `• Reg: ${(m as any).registerNumber}` : ''}</span>
                            </div>
                            <div className="text-slate-400 flex items-center gap-1.5 font-mono">
                              <Phone className="w-3.5 h-3.5 text-cyan-500/60" />
                              <span>{m.phone}</span>
                            </div>
                            {m.email && (
                              <div className="text-slate-400 flex items-center gap-1.5 font-mono">
                                <Mail className="w-3.5 h-3.5 text-cyan-500/60" />
                                <span>{m.email}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {canManagePayments && (
                      <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0b101d] space-y-3 text-xs font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase">
                              Payment &amp; Email Status
                            </span>
                            <span className="text-slate-100 font-bold uppercase">
                              {t.paymentStatus || 'free'}
                              {t.paymentAmount ? ` — INR ${t.paymentAmount}` : ''}
                            </span>
                            {t.paymentRef && (
                              <span className="text-cyan-400 block text-[11px] mt-0.5">
                                UTR: {t.paymentRef}
                              </span>
                            )}
                            <span className="text-slate-400 block text-[10px] mt-0.5">
                              Confirmation Email: {t.emailStatus || 'not_sent'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {t.paymentScreenshotId && (
                              <button
                                type="button"
                                disabled={loadingShotId === t._id}
                                onClick={() => handleViewScreenshot(t._id)}
                                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold"
                              >
                                {loadingShotId === t._id ? 'Loading...' : 'View Screenshot'}
                              </button>
                            )}
                            {(t.paymentStatus === 'free' || t.paymentStatus === 'verified' || !t.paymentStatus) && (
                              <button
                                type="button"
                                disabled={busyTeamId === t._id}
                                onClick={() => handleSendConfirmationEmail(t._id)}
                                className="px-3 py-1.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 font-bold disabled:opacity-40"
                              >
                                Send Confirmation Email
                              </button>
                            )}
                          </div>
                        </div>

                        {screenshotUrls[t._id] && (
                          <div className="space-y-1.5">
                            <img
                              src={screenshotUrls[t._id]}
                              alt="Payment Screenshot"
                              className="max-h-60 rounded border border-slate-700 bg-black object-contain"
                            />
                            <a
                              href={screenshotUrls[t._id]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block text-[11px] text-cyan-400 underline"
                            >
                              Open signed screenshot in new tab
                            </a>
                          </div>
                        )}

                        {(t.paymentStatus === 'pending' || t.paymentStatus === 'rejected') && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                            <button
                              type="button"
                              disabled={busyTeamId === t._id}
                              onClick={() => handlePaymentDecision(t._id, 'verify')}
                              className="px-3 py-1.5 rounded bg-emerald-500 text-black font-bold hover:bg-emerald-400 disabled:opacity-40"
                            >
                              Verify &amp; Send Ticket
                            </button>
                            {t.paymentStatus === 'pending' && (
                              <>
                                <input
                                  type="text"
                                  value={rejectReasons[t._id] || ''}
                                  onChange={(e) =>
                                    setRejectReasons((prev) => ({
                                      ...prev,
                                      [t._id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Rejection reason..."
                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-slate-200"
                                />
                                <button
                                  type="button"
                                  disabled={busyTeamId === t._id}
                                  onClick={() => handlePaymentDecision(t._id, 'reject')}
                                  className="px-3 py-1.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 font-bold disabled:opacity-40"
                                >
                                  Reject Pending
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-2 flex justify-end">
                      <Link
                        href={`/checkin?manual=${t.teamId}&from=/organizer/teams`}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-mono font-bold flex items-center gap-1.5 transition"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        {t.checkedIn ? 'Review Check-In Record' : 'Check In This Team Now'}
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-800 text-xs font-mono text-slate-400">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
