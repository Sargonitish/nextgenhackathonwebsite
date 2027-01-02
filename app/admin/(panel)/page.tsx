'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Users,
  UserCheck,
  Activity,
  Timer,
  Play,
  ArrowRight,
  Bell,
  RefreshCw,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { generateExecutiveReportPdf } from '@/lib/executiveReportPdf';
import {
  PortalCard,
  PortalPageHeader,
  PortalStatusPill,
} from '@/components/portal/PortalPrimitives';
import SystemHealthCard from '@/components/admin/SystemHealthCard';

const ChartPlaceholder = () => (
  <div className="h-56 w-full rounded-xl bg-white/[0.03] animate-pulse" />
);

const RegistrationVelocityChart = dynamic(
  () =>
    import('@/components/admin/AdminDashboardCharts').then((m) => m.RegistrationVelocityChart),
  { ssr: false, loading: ChartPlaceholder }
);

const TracksBreakdownChart = dynamic(
  () => import('@/components/admin/AdminDashboardCharts').then((m) => m.TracksBreakdownChart),
  { ssr: false, loading: ChartPlaceholder }
);

const HourlyCheckinsChart = dynamic(
  () => import('@/components/admin/AdminDashboardCharts').then((m) => m.HourlyCheckinsChart),
  {
    ssr: false,
    loading: () => <div className="h-48 w-full rounded-xl bg-white/[0.03] animate-pulse" />,
  }
);

export default function AdminDashboardPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [startingTimer, setStartingTimer] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);

  const fetchStats = useCallback(
    async (silent = false) => {
      try {
        const url = eventId ? `/api/admin/stats?event=${eventId}` : '/api/admin/stats';
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (err) {
        console.error('Error fetching dashboard stats:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId]
  );

  const { liveEnabled, toggleLive, isSyncing, updatedLabel, triggerRefresh } = useLiveRefresh({
    onRefresh: () => fetchStats(true),
    intervalMs: 15_000,
  });

  useEffect(() => {
    fetchStats(false);
  }, [fetchStats]);

  const handleQuickStartTimer = async () => {
    if (!stats?.eventId) return;
    setStartingTimer(true);
    try {
      const res = await fetch('/api/admin/timer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: stats.eventId,
          action: 'start',
        }),
      });
      if (res.ok) {
        toast.success('Event timer started.');
        fetchStats(true);
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to start timer');
      }
    } catch {
      toast.error('Network error starting timer');
    } finally {
      setStartingTimer(false);
    }
  };

  const handleExportExecutiveReport = async () => {
    setExportingReport(true);
    try {
      const targetEventId = eventId || stats?.eventId || '';
      const url = targetEventId
        ? `/api/admin/reports/summary?event=${encodeURIComponent(targetEventId)}`
        : '/api/admin/reports/summary';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to load executive summary data');
        return;
      }
      await generateExecutiveReportPdf(data);
      toast.success('Executive Summary PDF downloaded.');
    } catch {
      toast.error('Failed to generate Executive Summary PDF');
    } finally {
      setExportingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-[var(--portal-label-2)] text-sm gap-2.5">
        <RefreshCw className="w-4 h-4 animate-spin text-[var(--portal-accent-text)]" />
        <span>Loading overview...</span>
      </div>
    );
  }

  const timerStatus = stats?.timer?.status || 'not_started';
  const checkinPct =
    stats?.totalTeams > 0 ? Math.round((stats.checkedInTeams / stats.totalTeams) * 100) : 0;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PortalPageHeader
        eyebrow={stats?.eventName || 'Active Hackathon'}
        title="Overview"
        description="Live registrations, desk check-in progress, conversion funnel, and countdown controls."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportExecutiveReport}
              disabled={exportingReport || !stats?.eventId}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-[13px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              title="Download branded A4 Executive Summary PDF"
            >
              <FileDown className="w-4 h-4 text-[var(--portal-accent-text)]" aria-hidden="true" />
              <span>{exportingReport ? 'Generating PDF...' : 'Executive Report (PDF)'}</span>
            </button>
            <button
              type="button"
              onClick={toggleLive}
              className={`min-h-[38px] px-3.5 rounded-xl border text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                liveEnabled
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-[var(--portal-success)]'
                  : 'border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)]'
              }`}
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
              aria-label="Refresh overview"
              title="Refresh overview"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)] flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      {/* Pending Organizer Applications Banner */}
      {stats?.pendingOrganizers > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-[var(--portal-warning)] shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--portal-label)]">
                {stats.pendingOrganizers} organizer{' '}
                {stats.pendingOrganizers === 1 ? 'application' : 'applications'} awaiting review
              </h2>
              <p className="text-[13px] text-[var(--portal-label-2)] mt-0.5">
                Approve crew accounts and assign desk check-in or payment permissions.
              </p>
            </div>
          </div>
          <Link
            href="/admin/organizers"
            className="min-h-[40px] px-4 rounded-xl bg-[var(--portal-accent-fill)] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity shrink-0"
          >
            <span>Review Applications</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Leading Focus Block: Live Countdown & Quick Controls */}
      <PortalCard className="bg-[var(--portal-surface)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EA580C]/15 border border-[#EA580C]/30 flex items-center justify-center text-[var(--portal-accent-text)] shrink-0">
              <Timer className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-semibold text-[var(--portal-label)]">
                  Live Hackathon Countdown
                </h2>
                <PortalStatusPill
                  tone={
                    timerStatus === 'running'
                      ? 'success'
                      : timerStatus === 'paused'
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  {timerStatus.replace('_', ' ')}
                </PortalStatusPill>
              </div>
              <p className="text-[13.5px] text-[var(--portal-label-2)]">
                Synced across the homepage, auditorium projector view, and participant hub without clock drift.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {timerStatus !== 'running' && (
              <button
                type="button"
                onClick={handleQuickStartTimer}
                disabled={startingTimer}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--portal-accent-fill)] hover:opacity-95 text-white text-[13.5px] font-semibold inline-flex items-center gap-2 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{startingTimer ? 'Starting...' : 'Start 24h Timer'}</span>
              </button>
            )}
            <Link
              href={eventId ? `/admin/timer?event=${eventId}` : '/admin/timer'}
              className="min-h-[42px] px-4 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Timer Console</span>
              <ArrowRight className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
            </Link>
            <Link
              href="/live"
              target="_blank"
              className="min-h-[42px] px-4 rounded-xl border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Projector View</span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--portal-label-2)]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </PortalCard>

      {/* 3-Column Asymmetric Metric Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <PortalCard>
          <div className="flex items-center justify-between text-[13px] font-medium text-[var(--portal-label-2)]">
            <span>Registered Teams</span>
            <Users className="w-4 h-4 text-[var(--portal-accent-text)]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="portal-tabular font-mono text-3xl font-bold text-[var(--portal-label)]">
              {stats?.totalTeams ?? 0}
            </span>
            <span className="portal-tabular font-mono text-xs text-[var(--portal-success)]">
              +{stats?.todayTeams ?? 0} today
            </span>
          </div>
          <p className="text-xs text-[var(--portal-label-2)] mt-1.5">
            New teams counted since midnight IST
          </p>
        </PortalCard>

        <PortalCard>
          <div className="flex items-center justify-between text-[13px] font-medium text-[var(--portal-label-2)]">
            <span>Desk Check-In</span>
            <UserCheck className="w-4 h-4 text-[var(--portal-success)]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="portal-tabular font-mono text-3xl font-bold text-[var(--portal-label)]">
              {stats?.checkedInTeams ?? 0}
              <span className="text-lg font-normal text-[var(--portal-label-2)]">
                {' '}
                / {stats?.totalTeams ?? 0}
              </span>
            </span>
            <span className="portal-tabular font-mono text-xs font-semibold text-[var(--portal-success)]">
              {checkinPct}%
            </span>
          </div>
          <div className="w-full bg-white/[0.07] h-2 rounded-full mt-2.5 overflow-hidden">
            <div
              className="bg-emerald-400 h-full rounded-full transition-all"
              style={{ width: `${checkinPct}%` }}
            />
          </div>
        </PortalCard>

        <PortalCard>
          <div className="flex items-center justify-between text-[13px] font-medium text-[var(--portal-label-2)]">
            <span>Registration Portal</span>
            <Activity className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <PortalStatusPill
              tone={stats?.registrationOpen ? 'success' : 'danger'}
              icon={stats?.registrationOpen ? CheckCircle2 : Clock}
            >
              {stats?.registrationOpen ? 'Open for Teams' : 'Closed'}
            </PortalStatusPill>
          </div>
          <Link
            href={eventId ? `/admin/settings?event=${eventId}` : '/admin/settings'}
            className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--portal-accent-text)] hover:underline"
          >
            <span>Configure deadlines and capacity</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </PortalCard>
      </div>

      {/* Analytics Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PortalCard title="Registration Velocity" subtitle="New teams per day over the last 7 days">
          <RegistrationVelocityChart data={stats?.timelineData || []} />
        </PortalCard>

        <PortalCard
          title="Conversion Funnel"
          subtitle="Registered through verified, checked in, submitted, and judged"
        >
          <div className="space-y-3.5 pt-1">
            {(stats?.funnelData || []).map((item: { stage: string; count: number }, idx: number) => {
              const base = Math.max(1, stats?.totalTeams || 1);
              const pct = stats?.totalTeams > 0 ? Math.round((item.count / base) * 100) : 0;
              return (
                <div key={item.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[var(--portal-label)] font-medium">
                      {idx + 1}. {item.stage}
                    </span>
                    <span className="portal-tabular font-mono text-xs text-[var(--portal-label)]">
                      {item.count}{' '}
                      <span className="text-[var(--portal-label-2)]">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EA580C] transition-all"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </PortalCard>
      </div>

      {/* Analytics Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PortalCard title="Tracks Breakdown" subtitle="Teams per innovation track">
          <TracksBreakdownChart data={stats?.tracksData || []} />
        </PortalCard>

        <PortalCard title="Top Participating Colleges" subtitle="Grouped by team leader college">
          {!stats?.topColleges || stats.topColleges.length === 0 ? (
            <p className="text-sm text-[var(--portal-label-2)] py-12 text-center">
              No college data recorded yet.
            </p>
          ) : (
            <div className="space-y-3 pt-1">
              {stats.topColleges.map((col: { college: string; count: number }) => {
                const maxCol = Math.max(1, stats.topColleges[0]?.count || 1);
                const barPct = Math.round((col.count / maxCol) * 100);
                return (
                  <div key={col.college} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="truncate text-[var(--portal-label)]">{col.college}</span>
                      <span className="portal-tabular font-mono text-xs text-[var(--portal-label-2)] shrink-0">
                        {col.count} {col.count === 1 ? 'team' : 'teams'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PortalCard>
      </div>

      {/* Hourly Check-In Throughput */}
      {Array.isArray(stats?.hourlyCheckins) && stats.hourlyCheckins.length > 0 && (
        <PortalCard
          title="Hourly Check-In Throughput (IST)"
          subtitle="Teams verified at the desk per hour"
        >
          <HourlyCheckinsChart data={stats.hourlyCheckins} />
        </PortalCard>
      )}

      {/* System Health & One-Click Backup */}
      <SystemHealthCard eventId={eventId || stats?.eventId} />

      {/* Recently Registered Teams */}
      <PortalCard
        title="Recent Registrations"
        subtitle="Latest 5 teams in this edition"
        padded={false}
        action={
          <Link
            href={eventId ? `/admin/registrations?event=${eventId}` : '/admin/registrations'}
            className="text-[13px] font-medium text-[var(--portal-accent-text)] hover:underline inline-flex items-center gap-1"
          >
            <span>All Registrations</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-[var(--portal-hairline)] text-xs text-[var(--portal-label-2)] bg-[var(--portal-elevated)]/50">
                <th className="py-3 px-5 font-medium">Team ID</th>
                <th className="py-3 px-4 font-medium">Team Name</th>
                <th className="py-3 px-4 font-medium">Track</th>
                <th className="py-3 px-4 font-medium">Leader Email</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-5 font-medium text-right">Registered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--portal-hairline)]">
              {stats?.recentTeams?.map((t: any) => (
                <tr key={t.teamId} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[var(--portal-accent-text)]">
                    {t.teamId}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[var(--portal-label)]">
                    {t.teamName}
                  </td>
                  <td className="py-3.5 px-4 text-[var(--portal-label-2)]">{t.track}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[var(--portal-label-2)]">
                    {t.leaderEmail}
                  </td>
                  <td className="py-3.5 px-4">
                    <PortalStatusPill
                      tone={t.checkedIn ? 'success' : 'neutral'}
                      icon={t.checkedIn ? CheckCircle2 : Clock}
                    >
                      {t.checkedIn ? 'Checked In' : 'Registered'}
                    </PortalStatusPill>
                  </td>
                  <td className="py-3.5 px-5 font-mono text-xs text-[var(--portal-label-2)] text-right portal-tabular">
                    {new Date(t.createdAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Kolkata',
                    })}{' '}
                    IST
                  </td>
                </tr>
              ))}
              {(!stats?.recentTeams || stats.recentTeams.length === 0) && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-sm text-[var(--portal-label-2)]"
                  >
                    No teams have registered yet for this edition.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PortalCard>
    </div>
  );
}
