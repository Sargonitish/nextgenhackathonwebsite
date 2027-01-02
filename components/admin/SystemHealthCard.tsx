'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Database,
  Mail,
  FileSpreadsheet,
  Webhook,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { PortalCard, PortalStatusPill } from '@/components/portal/PortalPrimitives';

interface SystemHealthData {
  checkedAt: string;
  database: {
    connected: boolean;
    lastMigrationId: number | null;
    lastMigrationHash: string | null;
    lastMigrationAt: number | null;
  };
  event: {
    id: string;
    name: string;
    slug: string;
    registrationOpen: boolean;
    registeredTeams: number;
    maxTeams: number | null;
  } | null;
  smtp: {
    configuredCount: number;
    usableCount: number;
    brokenCount: number;
    sentLast24h: number;
    totalDailyCapacity: number;
    remainingQuota: number;
    autoFailover: boolean;
  };
  googleFormBackup: {
    enabled: boolean;
    syncedTeams: number;
    registrationMirror: boolean;
    logsMirror: boolean;
  };
  opsWebhook: {
    enabled: boolean;
    provider: 'discord' | 'slack' | null;
  };
  environment: {
    cloudinary: boolean;
    googleOAuth: boolean;
    certSecret: boolean;
  };
}

export default function SystemHealthCard({ eventId }: { eventId?: string }) {
  const [data, setData] = useState<SystemHealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const url = `/api/admin/system-health${eventId ? `?event=${encodeURIComponent(eventId)}` : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // Ignore transient refresh failures
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleDownloadBackup = async (format: 'json' | 'csv') => {
    setExporting(format);
    try {
      const params = new URLSearchParams({ format });
      if (eventId) params.set('event', eventId);
      const res = await fetch(`/api/admin/backup/export?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to download backup');
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `hackx-backup.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error('Network error while exporting backup');
    } finally {
      setExporting(null);
    }
  };

  const smtpPct =
    data && data.smtp.totalDailyCapacity > 0
      ? Math.min(100, Math.round((data.smtp.sentLast24h / data.smtp.totalDailyCapacity) * 100))
      : 0;

  return (
    <PortalCard
      title="System Health & Backups"
      subtitle="Live readiness across Postgres migrations, SMTP failover quota, backup mirror, and webhooks"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadBackup('json')}
            disabled={exporting !== null}
            className="min-h-[34px] px-3 rounded-lg bg-[var(--portal-accent-fill)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting === 'json' ? 'Exporting...' : 'Full Backup (JSON)'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadBackup('csv')}
            disabled={exporting !== null}
            className="min-h-[34px] px-3 rounded-lg border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] hover:bg-white/[0.08] text-[var(--portal-label)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting === 'csv' ? 'Exporting...' : 'Teams CSV'}</span>
          </button>
          <button
            type="button"
            onClick={loadHealth}
            disabled={loading}
            aria-label="Refresh system health"
            className="min-h-[34px] min-w-[34px] rounded-lg border border-[var(--portal-hairline-strong)] bg-[var(--portal-elevated)] text-[var(--portal-label-2)] hover:text-[var(--portal-label)] inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      }
    >
      {!data ? (
        <div className="py-6 text-center text-xs text-[var(--portal-label-2)]">
          Checking live system health...
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Database & Migration */}
            <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--portal-label-2)]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Database
                    className={`w-3.5 h-3.5 ${data.database.connected ? 'text-emerald-400' : 'text-red-400'}`}
                    aria-hidden="true"
                  />
                  Postgres
                </span>
                <PortalStatusPill tone={data.database.connected ? 'success' : 'danger'}>
                  {data.database.connected ? 'Connected' : 'Disconnected'}
                </PortalStatusPill>
              </div>
              <div className="font-mono text-xs text-[var(--portal-label)]">
                {data.database.lastMigrationId
                  ? `Migration #${data.database.lastMigrationId}`
                  : 'Schema ready'}
              </div>
              <div className="font-mono text-[11px] text-[var(--portal-label-2)] truncate">
                {data.database.lastMigrationHash
                  ? `Hash: ${data.database.lastMigrationHash}`
                  : 'No journal row'}
              </div>
            </div>

            {/* SMTP Multi-Sender Quota */}
            <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--portal-label-2)]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Mail className="w-3.5 h-3.5 text-[var(--portal-accent-text)]" aria-hidden="true" />
                  SMTP Pool
                </span>
                <PortalStatusPill
                  tone={
                    data.smtp.configuredCount === 0 || data.smtp.usableCount === 0
                      ? 'danger'
                      : data.smtp.brokenCount > 0 || smtpPct > 85
                        ? 'warning'
                        : 'success'
                  }
                >
                  {data.smtp.usableCount}/{data.smtp.configuredCount} ready
                </PortalStatusPill>
              </div>
              <div className="font-mono text-xs text-[var(--portal-label)] portal-tabular">
                {data.smtp.remainingQuota} left / 24h
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full ${smtpPct > 85 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  style={{ width: `${smtpPct}%` }}
                />
              </div>
            </div>

            {/* Google Form Live Mirror */}
            <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--portal-label-2)]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  Form Mirror
                </span>
                <PortalStatusPill tone={data.googleFormBackup.enabled ? 'success' : 'neutral'}>
                  {data.googleFormBackup.enabled ? 'Active' : 'Off'}
                </PortalStatusPill>
              </div>
              <div className="font-mono text-xs text-[var(--portal-label)] portal-tabular">
                {data.googleFormBackup.syncedTeams} teams mirrored
              </div>
              <Link
                href="/admin/settings"
                className="font-mono text-[11px] text-[var(--portal-accent-text)] hover:underline inline-block"
              >
                Configure mirror
              </Link>
            </div>

            {/* Ops Webhook */}
            <div className="rounded-xl border border-[var(--portal-hairline)] bg-[var(--portal-elevated)]/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--portal-label-2)]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Webhook className="w-3.5 h-3.5 text-violet-400" aria-hidden="true" />
                  Ops Alerts
                </span>
                <PortalStatusPill tone={data.opsWebhook.enabled ? 'success' : 'neutral'}>
                  {data.opsWebhook.enabled
                    ? (data.opsWebhook.provider || 'Active').toUpperCase()
                    : 'Off'}
                </PortalStatusPill>
              </div>
              <div className="font-mono text-xs text-[var(--portal-label)]">
                {data.event?.maxTeams
                  ? `${data.event.registeredTeams} / ${data.event.maxTeams} cap`
                  : `${data.event?.registeredTeams ?? 0} teams (no cap)`}
              </div>
              <Link
                href="/admin/settings"
                className="font-mono text-[11px] text-[var(--portal-accent-text)] hover:underline inline-block"
              >
                Webhook settings
              </Link>
            </div>
          </div>

          {/* Environment Readiness Strip */}
          <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[11px] text-[var(--portal-label-2)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--portal-label-2)]" aria-hidden="true" />
              Env readiness:
            </span>
            <span className="inline-flex items-center gap-1">
              {data.environment.googleOAuth ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              )}
              Google OAuth
            </span>
            <span className="inline-flex items-center gap-1">
              {data.environment.cloudinary ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              )}
              Cloudinary
            </span>
            <span className="inline-flex items-center gap-1">
              {data.environment.certSecret ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              )}
              Cert Secret
            </span>
          </div>
        </div>
      )}
    </PortalCard>
  );
}
