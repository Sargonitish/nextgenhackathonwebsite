'use client';

import React, { useState, useEffect } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import Link from 'next/link';
import {
  QrCode,
  Users,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  RefreshCw,
  Loader2,
  Compass,
  CreditCard,
} from 'lucide-react';

interface Stats {
  eventName?: string;
  totalTeams: number;
  checkedIn: number;
  remaining: number;
  pendingPaymentsCount?: number;
  verifiedPaymentsCount?: number;
  isPaidEvent?: boolean;
  tracksData: Array<{ title: string; count: number }>;
  registrationOpen: boolean;
  organizerName?: string;
  duty?: string;
  permissions?: {
    checkin: boolean;
    viewTeams: boolean;
    viewContacts: boolean;
    managePayments: boolean;
  };
}

export default function OrganizerDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch('/api/organizer/stats', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useLiveRefresh({
    onRefresh: () => loadStats(false),
    intervalMs: 15_000,
  });

  useEffect(() => {
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mb-2" />
        <span className="text-xs font-mono">Loading operations desk...</span>
      </div>
    );
  }

  const checkinRate = stats?.totalTeams
    ? Math.round((stats.checkedIn / stats.totalTeams) * 100)
    : 0;
  const canCheckin = stats?.permissions?.checkin ?? true;
  const canViewTeams = stats?.permissions?.viewTeams ?? true;
  const canManagePayments = Boolean(stats?.permissions?.managePayments);
  const pendingPayments = stats?.pendingPaymentsCount ?? 0;

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0b0e17] p-6 sm:p-7 rounded-2xl border border-white/10">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-cyan-400 uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-4 h-4" /> Live Event Operations
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] border ${
                stats?.registrationOpen
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
              }`}
            >
              {stats?.registrationOpen ? 'Registration Open' : 'Registration Closed'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {stats?.eventName || 'Hackathon Active Edition'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Signed in as <span className="text-slate-200 font-semibold">{stats?.organizerName}</span>
            {stats?.duty ? ` (${stats.duty.replace('_', ' ')})` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadStats(true)}
          disabled={refreshing}
          className="self-start sm:self-center min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-2 transition cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Role-Aware Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {canManagePayments && canViewTeams && (
          <Link
            href="/organizer/teams?paymentStatus=pending"
            className="group rounded-2xl bg-[#0b0e17] border border-amber-500/35 hover:border-amber-400 p-6 transition-all flex flex-col justify-between gap-5"
          >
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <CreditCard className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {pendingPayments} Pending
              </span>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white group-hover:text-amber-300 transition">
                Payment Approvals
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Inspect UTRs and screenshots, verify or reject pending payments, and send confirmation tickets.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <span>Open approval queue</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        )}

        {canViewTeams && (
          <Link
            href="/organizer/teams"
            className="group rounded-2xl bg-[#0b0e17] border border-white/10 hover:border-cyan-400/60 p-6 transition-all flex flex-col justify-between gap-5"
          >
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                <Users className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono text-slate-300 bg-white/[0.05] border border-white/10">
                {stats?.totalTeams ?? 0} Teams
              </span>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white group-hover:text-cyan-300 transition">
                Participant Roster
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Browse teams by track, search by ID or member name, and inspect full team details in the split drawer.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-300">
              <span>Open roster workspace</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        )}

        {canCheckin && (
          <Link
            href="/checkin?from=/organizer"
            className="group rounded-2xl bg-[#0b0e17] border border-emerald-500/35 hover:border-emerald-400 p-6 transition-all flex flex-col justify-between gap-5"
          >
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
                <QrCode className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">
                {checkinRate}% Checked In
              </span>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white group-hover:text-emerald-300 transition">
                Desk QR Scanner
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Scan participant QR tickets at the registration desk and mark individual member attendance.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
              <span>Launch camera scanner</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        )}
      </div>

      {/* KPI Counters */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${canManagePayments ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
        <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>TOTAL TEAMS</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-white">
            {stats?.totalTeams ?? 0}
          </div>
          <div className="text-xs text-slate-400">Registered in active edition</div>
        </div>

        <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-emerald-400">
            <span>CHECKED IN</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-emerald-300">
            {stats?.checkedIn ?? 0}
          </div>
          <div className="text-xs text-slate-400">{checkinRate}% of registered teams</div>
        </div>

        <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-amber-400">
            <span>AWAITING ARRIVAL</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-amber-300">
            {stats?.remaining ?? 0}
          </div>
          <div className="text-xs text-slate-400">Pending desk check-in</div>
        </div>

        {canManagePayments && (
          <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-amber-300">
              <span>PENDING PAYMENTS</span>
              <CreditCard className="w-4 h-4 text-amber-300" />
            </div>
            <div className="text-3xl font-bold font-mono text-white">
              {pendingPayments}
            </div>
            <div className="text-xs text-slate-400">
              {stats?.verifiedPaymentsCount ?? 0} verified payments
            </div>
          </div>
        )}
      </div>

      {/* Progress Bar */}
      <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-slate-300">
          <span>DESK CHECK-IN COMPLETION</span>
          <span className="text-cyan-400 font-bold">{checkinRate}%</span>
        </div>
        <div className="h-2 w-full bg-white/[0.05] rounded-full overflow-hidden border border-white/10">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, checkinRate))}%` }}
          />
        </div>
      </div>

      {/* Track Distribution */}
      {stats?.tracksData && stats.tracksData.length > 0 && (
        <div className="bg-[#0b0e17] border border-white/10 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            Distribution by Track
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.tracksData.map((t, idx) => (
              <Link
                key={idx}
                href={`/organizer/teams?track=${encodeURIComponent(t.title)}`}
                className="bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 rounded-xl p-4 space-y-1 transition"
              >
                <div className="text-xs text-slate-400 truncate" title={t.title}>
                  {t.title}
                </div>
                <div className="text-xl font-bold font-mono text-white">
                  {t.count} <span className="text-xs font-normal text-slate-400">teams</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
