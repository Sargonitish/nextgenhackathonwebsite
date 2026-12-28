'use client';

import React, { useState, useEffect } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import Link from 'next/link';
import {
  QrCode,
  Users,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Loader2,
  CreditCard,
  HandHelping,
  Scale,
  Award,
} from 'lucide-react';
import {
  PortalCard,
  PortalPageHeader,
  PortalStatusPill,
} from '@/components/portal/PortalPrimitives';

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
    manageCertificates?: boolean;
    judgeProjects?: boolean;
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
      <div className="py-24 flex items-center justify-center gap-2 text-[var(--portal-label-2)] text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--portal-accent-text)]" />
        <span>Loading operations desk...</span>
      </div>
    );
  }

  const checkinRate = stats?.totalTeams
    ? Math.round((stats.checkedIn / stats.totalTeams) * 100)
    : 0;
  const canCheckin = stats?.permissions?.checkin ?? true;
  const canViewTeams = stats?.permissions?.viewTeams ?? true;
  const canManagePayments = Boolean(stats?.permissions?.managePayments);
  const canManageCertificates = Boolean(stats?.permissions?.manageCertificates);
  const canJudgeProjects = Boolean(stats?.permissions?.judgeProjects);
  const pendingPayments = stats?.pendingPaymentsCount ?? 0;

  // One leading primary action tailored to what needs attention right now
  const primaryAction =
    canManagePayments && canViewTeams && pendingPayments > 0
      ? {
          href: '/organizer/teams?paymentStatus=pending',
          badge: `${pendingPayments} Pending`,
          title: 'Review Pending UPI Payments',
          description:
            'Inspect submitted UTRs and receipts, verify eligible teams, and unlock their QR tickets.',
          cta: 'Open Payment Queue',
          icon: CreditCard,
        }
      : canCheckin
        ? {
            href: '/checkin?from=/organizer',
            badge: `${checkinRate}% Checked In`,
            title: 'Desk QR Scanner',
            description:
              'Scan team passes for gate check-in, assign Table / Bay numbers, and redeem meal or kit passes.',
            cta: 'Launch Camera Scanner',
            icon: QrCode,
          }
        : {
            href: '/organizer/teams',
            badge: `${stats?.totalTeams ?? 0} Teams`,
            title: 'Participant Roster',
            description:
              'Search teams by ID, track, or member name and inspect live registration details.',
            cta: 'Open Roster',
            icon: Users,
          };

  const PrimaryIcon = primaryAction.icon;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        eyebrow="Live Event Operations"
        title={stats?.eventName || 'Hackathon Operations'}
        description={`Signed in as ${stats?.organizerName || 'Organizer'}${
          stats?.duty ? ` (${stats.duty.replace('_', ' ')})` : ''
        }`}
        status={
          <PortalStatusPill
            tone={stats?.registrationOpen ? 'success' : 'neutral'}
            icon={stats?.registrationOpen ? CheckCircle2 : Clock}
          >
            {stats?.registrationOpen ? 'Registration Open' : 'Registration Closed'}
          </PortalStatusPill>
        }
        actions={
          <button
            type="button"
            onClick={() => loadStats(true)}
            disabled={refreshing}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--portal-elevated)] hover:bg-white/[0.08] border border-[var(--portal-hairline-strong)] text-[13px] font-medium text-[var(--portal-label)] inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      {/* One Leading Hero Action + Compact Secondary Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Link
          href={primaryAction.href}
          className="lg:col-span-7 group rounded-2xl border border-[#EA580C]/35 bg-[var(--portal-surface)] hover:border-[#EA580C]/65 p-6 flex flex-col justify-between gap-6 transition-colors"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EA580C]/15 border border-[#EA580C]/30 flex items-center justify-center text-[var(--portal-accent-text)]">
              <PrimaryIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <PortalStatusPill tone="accent">{primaryAction.badge}</PortalStatusPill>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--portal-label)]">
              {primaryAction.title}
            </h2>
            <p className="text-sm text-[var(--portal-label-2)] leading-relaxed">
              {primaryAction.description}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--portal-accent-text)]">
            <span>{primaryAction.cta}</span>
            <ArrowRight
              className="w-4 h-4 group-hover:translate-x-1 transition-transform"
              aria-hidden="true"
            />
          </div>
        </Link>

        {/* Secondary Role Shortcuts (Inset Grouped List) */}
        <PortalCard title="Quick Actions" padded={false} className="lg:col-span-5">
          <div className="divide-y divide-[var(--portal-hairline)]">
            {canCheckin && primaryAction.href !== '/checkin?from=/organizer' && (
              <Link
                href="/checkin?from=/organizer"
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                  <QrCode className="w-4 h-4 text-[var(--portal-success)]" aria-hidden="true" />
                  <span>Desk QR Scanner</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
              </Link>
            )}
            {canViewTeams && (
              <Link
                href="/organizer/teams"
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                  <Users className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
                  <span>Participant Roster</span>
                </span>
                <span className="portal-tabular font-mono text-xs text-[var(--portal-label-2)]">
                  {stats?.totalTeams ?? 0}
                </span>
              </Link>
            )}
            {canManagePayments && canViewTeams && (
              <Link
                href="/organizer/teams?paymentStatus=pending"
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                  <CreditCard className="w-4 h-4 text-[var(--portal-warning)]" aria-hidden="true" />
                  <span>Payment Approvals</span>
                </span>
                <span className="portal-tabular font-mono text-xs text-[var(--portal-warning)] font-semibold">
                  {pendingPayments} pending
                </span>
              </Link>
            )}
            <Link
              href="/organizer/help"
              className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                <HandHelping
                  className="w-4 h-4 text-[var(--portal-accent-text)]"
                  aria-hidden="true"
                />
                <span>Mentor &amp; Table Help Queue</span>
              </span>
              <ArrowRight className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
            </Link>
            {canJudgeProjects && (
              <Link
                href="/judge"
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                  <Scale className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
                  <span>Judge Projects</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
              </Link>
            )}
            {canManageCertificates && (
              <Link
                href="/organizer/certificates"
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.03] transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-medium text-[var(--portal-label)]">
                  <Award className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
                  <span>Certificates</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--portal-label-2)]" aria-hidden="true" />
              </Link>
            )}
          </div>
        </PortalCard>
      </div>

      {/* Grouped Inset Metrics + Track Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PortalCard title="Check-In Progress" subtitle="Live attendance across the active edition">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="portal-tabular font-mono text-3xl font-bold text-[var(--portal-label)]">
                {stats?.checkedIn ?? 0}
                <span className="text-lg font-normal text-[var(--portal-label-2)]">
                  {' '}
                  / {stats?.totalTeams ?? 0} teams
                </span>
              </span>
              <span className="portal-tabular font-mono text-sm font-semibold text-[var(--portal-success)]">
                {checkinRate}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${checkinRate}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)] p-3.5">
                <div className="text-xs text-[var(--portal-label-2)]">Awaiting Arrival</div>
                <div className="portal-tabular font-mono text-xl font-bold text-[var(--portal-warning)] mt-1">
                  {stats?.remaining ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)] p-3.5">
                <div className="text-xs text-[var(--portal-label-2)]">
                  {canManagePayments ? 'Pending Payments' : 'Total Registered'}
                </div>
                <div className="portal-tabular font-mono text-xl font-bold text-[var(--portal-label)] mt-1">
                  {canManagePayments ? pendingPayments : (stats?.totalTeams ?? 0)}
                </div>
              </div>
            </div>
          </div>
        </PortalCard>

        <PortalCard title="Teams by Track" subtitle="Registration distribution per challenge track">
          {!stats?.tracksData || stats.tracksData.length === 0 ? (
            <p className="text-sm text-[var(--portal-label-2)] py-8 text-center">
              No tracks configured yet.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.tracksData.map((t) => {
                const pct =
                  stats.totalTeams > 0 ? Math.round((t.count / stats.totalTeams) * 100) : 0;
                return (
                  <div key={t.title} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[13.5px]">
                      <span className="truncate text-[var(--portal-label)] font-medium">
                        {t.title}
                      </span>
                      <span className="portal-tabular font-mono text-xs text-[var(--portal-label-2)] shrink-0">
                        {t.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#EA580C] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PortalCard>
      </div>
    </div>
  );
}
