'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CertificateFieldKey,
  CertificateOverlayField,
  EventCertificateConfig,
} from '@/db/schema';
import CertificateCanvas from './CertificateCanvas';
import SelectDropdown from './SelectDropdown';

const SAMPLE_FIELD_VALUES: Record<CertificateFieldKey, string> = {
  college: 'Tagore Engineering College',
  teamName: 'AgentForge',
  track: 'Autonomous Agents',
  department: 'CSE',
  year: '3rd Year',
  certId: 'HACKX-CERT-000001',
  teamCode: 'HACKX-001',
};

interface CertificateRecord {
  id: string;
  certId: string;
  teamCode: string;
  teamName: string;
  memberName: string;
  memberEmail: string;
  track: string;
  issuedAt: string;
  revoked: boolean;
  revokeReason: string | null;
  downloadCount: number;
  emailStatus: 'not_sent' | 'sending' | 'sent' | 'failed';
  emailSentAt: string | null;
  emailLastError: string | null;
  currentlyIneligible?: boolean;
}

interface AuditLogRecord {
  id: string;
  actorName: string;
  actorRole: 'admin' | 'organizer';
  action: string;
  targetCertId: string | null;
  details: string;
  createdAt: string;
}

interface DashboardPayload {
  event: {
    id: string;
    name: string;
    slug: string;
    teamIdPrefix: string;
    isActive: boolean;
  };
  config: EventCertificateConfig;
  emailTemplate: {
    subject: string;
    heading: string;
    bodyMarkdown: string;
    footerText: string;
  } | null;
  certificates: CertificateRecord[];
  stats: {
    totalIssued: number;
    activeCount: number;
    revokedCount: number;
    totalDownloads: number;
    uniqueDownloaded: number;
    emailsSent: number;
    emailsFailed: number;
    emailsPending: number;
    ineligibleFlagged: number;
  };
  auditLogs: AuditLogRecord[];
}

interface CertificateConsoleProps {
  role: 'admin' | 'organizer';
  eventIdParam?: string | null;
}

export default function CertificateConsole({
  role,
  eventIdParam,
}: CertificateConsoleProps) {
  const apiBase = role === 'admin' ? '/api/admin/certificates' : '/api/organizer/certificates';
  const querySuffix = role === 'admin' && eventIdParam ? `?event=${encodeURIComponent(eventIdParam)}` : '';

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [config, setConfig] = useState<EventCertificateConfig | null>(null);
  const [emailTpl, setEmailTpl] = useState({
    subject: '',
    heading: '',
    bodyMarkdown: '',
    footerText: '',
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState<'editor' | 'participants' | 'audit'>('editor');
  const [placementMode, setPlacementMode] = useState<'name' | 'qr' | CertificateFieldKey | null>('name');
  const [sampleName, setSampleName] = useState('Aarav Sharma');
  const [sampleFieldValues, setSampleFieldValues] =
    useState<Record<CertificateFieldKey, string>>(SAMPLE_FIELD_VALUES);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'sent' | 'failed' | 'revoked' | 'ineligible'>('all');

  // Chunked bulk dispatch state
  const [dispatching, setDispatching] = useState(false);
  const [dispatchStatus, setDispatchStatus] = useState<{
    mode: string;
    sent: number;
    failed: number;
    remaining: number;
  } | null>(null);
  const cancelDispatchRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}${querySuffix}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to load certificates console');
        setData(null);
        return;
      }
      setData(json);
      setConfig(json.config);
      if (json.emailTemplate) {
        setEmailTpl({
          subject: json.emailTemplate.subject || '',
          heading: json.emailTemplate.heading || '',
          bodyMarkdown: json.emailTemplate.bodyMarkdown || '',
          footerText: json.emailTemplate.footerText || '',
        });
      }
    } catch {
      toast.error('Network error loading certificates');
    } finally {
      setLoading(false);
    }
  }, [apiBase, querySuffix]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !data || !config) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('eventSlug', data.event.slug);

      const res = await fetch(`${apiBase}/upload`, { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Template upload failed');
        return;
      }
      setConfig({ ...config, templateUrl: json.url });
      toast.success('Template uploaded. Click Save Config to persist.');
    } catch {
      toast.error('Upload error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveConfig = async () => {
    if (!config || !data) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        eventId: data.event.id,
        config,
      };
      if (role === 'admin' && data.emailTemplate) {
        payload.emailTemplate = emailTpl;
      }

      const res = await fetch(`${apiBase}${querySuffix}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save configuration');
        return;
      }
      toast.success('Certificate configuration saved');
      await loadData();
    } catch {
      toast.error('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const runChunkedDispatch = async (mode: 'unsent' | 'failed') => {
    if (!data) return;
    cancelDispatchRef.current = false;
    setDispatching(true);
    let totalSent = 0;
    let totalFailed = 0;
    const MAX_ITERATIONS = 50;
    let iterations = 0;
    const excludeIds = new Set<string>();

    try {
      while (!cancelDispatchRef.current && iterations < MAX_ITERATIONS) {
        iterations += 1;
        const payload: Record<string, unknown> = {
          eventId: data.event.id,
          mode,
          batchSize: 10,
        };
        if (mode === 'failed' && excludeIds.size > 0) {
          payload.excludeIds = Array.from(excludeIds);
        }

        const res = await fetch(`${apiBase}/send-emails${querySuffix}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || 'Batch email failed');
          break;
        }

        const batchIds: unknown =
          json.attemptedIds || json.processedIds || json.failedIds;
        if (Array.isArray(batchIds)) {
          for (const id of batchIds) {
            if (typeof id === 'string' && id) {
              excludeIds.add(id);
            }
          }
        }

        const processed = Number(json.processed || 0);
        const sent = Number(json.sent || 0);
        const failed = Number(json.failed || 0);
        const remaining = Number(json.remaining || 0);

        totalSent += sent;
        totalFailed += failed;
        setDispatchStatus({
          mode,
          sent: totalSent,
          failed: totalFailed,
          remaining,
        });

        if (processed === 0 || remaining === 0 || (sent === 0 && failed > 0)) {
          break;
        }
      }
      toast.success(
        cancelDispatchRef.current
          ? `Dispatch cancelled (${totalSent} sent, ${totalFailed} failed)`
          : `Dispatch complete: ${totalSent} sent, ${totalFailed} failed`
      );
      await loadData();
    } catch {
      toast.error('Network error during email dispatch');
    } finally {
      setDispatching(false);
    }
  };

  const handleSingleEmail = async (certIdPk: string) => {
    if (!data) return;
    try {
      const res = await fetch(`${apiBase}/send-emails${querySuffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: data.event.id,
          mode: 'selected',
          certificateIds: [certIdPk],
          batchSize: 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to send');
        return;
      }
      toast.success(json.sent > 0 ? 'Certificate email sent' : 'Email failed (check SMTP logs)');
      await loadData();
    } catch {
      toast.error('Error sending email');
    }
  };

  const handleToggleRevoke = async (cert: CertificateRecord) => {
    if (!data) return;
    const nextRevoked = !cert.revoked;
    const reason = nextRevoked
      ? window.prompt(`Reason for revoking ${cert.certId} (${cert.memberName})?`, 'Eligibility updated')
      : null;
    if (nextRevoked && reason === null) return;

    try {
      const res = await fetch(
        `${apiBase}/${encodeURIComponent(cert.certId)}${querySuffix}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: data.event.id,
            revoked: nextRevoked,
            reason,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Action failed');
        return;
      }
      toast.success(nextRevoked ? `Revoked ${cert.certId}` : `Reinstated ${cert.certId}`);
      await loadData();
    } catch {
      toast.error('Failed to update certificate status');
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center gap-3 font-mono text-xs text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-signal" />
        Loading certificate console...
      </div>
    );
  }

  if (!data || !config) {
    return (
      <div className="p-6 border border-red-500/30 bg-red-500/10 font-mono text-xs text-red-300">
        Unable to load certificate workspace or missing permissions.
      </div>
    );
  }

  const filteredCerts = data.certificates.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.memberName.toLowerCase().includes(q) ||
      c.memberEmail.toLowerCase().includes(q) ||
      c.teamName.toLowerCase().includes(q) ||
      c.teamCode.toLowerCase().includes(q) ||
      c.certId.toLowerCase().includes(q);
    if (!matchesSearch) return false;

    if (filter === 'pending') return !c.revoked && c.emailStatus === 'not_sent';
    if (filter === 'sent') return c.emailStatus === 'sent';
    if (filter === 'failed') return c.emailStatus === 'failed';
    if (filter === 'revoked') return c.revoked;
    if (filter === 'ineligible') return Boolean(c.currentlyIneligible);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-rule bg-[#12141C] p-5">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-signal">
            <Award className="w-4 h-4" />
            <span>Certificates &amp; QR Verification</span>
          </div>
          <h1 className="font-grotesk text-2xl font-bold text-offwhite mt-1">
            {data.event.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/certificate?event=${encodeURIComponent(data.event.slug)}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-offwhite hover:border-signal"
          >
            <span>Public Portal</span>
            <ExternalLink className="w-3.5 h-3.5 text-signal" />
          </Link>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-offwhite hover:border-signal"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={handleSaveConfig}
            disabled={saving}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Config</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="border border-rule bg-[#12141C] p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Issued</div>
          <div className="font-grotesk text-2xl font-bold text-offwhite mt-1">
            {data.stats.totalIssued}
          </div>
          <div className="font-mono text-[11px] text-muted mt-0.5">
            {data.stats.activeCount} active &middot; {data.stats.revokedCount} revoked
          </div>
        </div>
        <div className="border border-rule bg-[#12141C] p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Downloads</div>
          <div className="font-grotesk text-2xl font-bold text-signal mt-1">
            {data.stats.totalDownloads}
          </div>
          <div className="font-mono text-[11px] text-muted mt-0.5">
            {data.stats.uniqueDownloaded} unique recipients
          </div>
        </div>
        <div className="border border-rule bg-[#12141C] p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Emails Sent</div>
          <div className="font-grotesk text-2xl font-bold text-emerald-400 mt-1">
            {data.stats.emailsSent}
          </div>
          <div className="font-mono text-[11px] text-muted mt-0.5">
            {data.stats.emailsPending} pending
          </div>
        </div>
        <div className="border border-rule bg-[#12141C] p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Email Failed</div>
          <div className="font-grotesk text-2xl font-bold text-red-400 mt-1">
            {data.stats.emailsFailed}
          </div>
          <div className="font-mono text-[11px] text-muted mt-0.5">Retryable</div>
        </div>
        <div className="border border-rule bg-[#12141C] p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Portal Status</div>
          <div className="font-grotesk text-lg font-bold text-offwhite mt-1">
            {config.enabled ? 'PUBLIC LIVE' : 'DISABLED'}
          </div>
          <div className="font-mono text-[11px] text-muted mt-0.5 truncate">
            {config.eligibility.replace(/_/g, ' ')}
          </div>
        </div>
      </div>

      {data.stats.ineligibleFlagged > 0 && (
        <div className="p-3.5 border border-amber-500/40 bg-amber-500/10 flex items-center justify-between gap-3 font-mono text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {data.stats.ineligibleFlagged} issued certificate(s) belong to participants who are
              currently ineligible under the active rule. Review and revoke explicitly if needed.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('participants');
              setFilter('ineligible');
            }}
            className="px-2.5 py-1 border border-amber-400/50 text-[11px] hover:bg-amber-500/20 shrink-0"
          >
            Inspect
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-rule pb-3">
        {[
          { id: 'editor', label: 'Template & Visual Editor' },
          { id: 'participants', label: `Participants & Dispatch (${data.certificates.length})` },
          { id: 'audit', label: role === 'admin' ? 'Email Template & Audit Logs' : 'Audit Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 font-mono text-xs uppercase tracking-wider border transition-colors ${
              tab === t.id
                ? 'bg-signal text-signal-ink border-signal font-bold'
                : 'bg-[#12141C] text-muted border-rule hover:text-offwhite'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Editor */}
      {tab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5 border border-rule bg-[#12141C] p-5">
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-3 p-3 border border-rule bg-[#0A0B0F] cursor-pointer">
                <div>
                  <div className="font-mono text-xs font-bold text-offwhite">
                    Enable Public /certificate Portal
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    Allows eligible participants to download
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#EA580C]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 border border-rule bg-[#0A0B0F] cursor-pointer">
                <div>
                  <div className="font-mono text-xs font-bold text-offwhite">
                    Bake QR Verification Code
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    Links to /verify/[certId]?token=...
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.verifyEnabled}
                  onChange={(e) => setConfig({ ...config, verifyEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#EA580C]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <label className="block font-mono text-xs uppercase text-muted">
                Certificate Template (PNG / JPG / WebP)
              </label>
              <label className="flex items-center justify-center gap-2 min-h-[44px] px-4 border border-dashed border-rule bg-[#0A0B0F] hover:border-signal cursor-pointer font-mono text-xs text-offwhite">
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-signal" />
                    <span>Uploading to Cloudinary...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 text-signal" />
                    <span>{config.templateUrl ? 'Replace Template Image' : 'Upload Template Image'}</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadTemplate}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  Font Family
                </label>
                <SelectDropdown
                  variant="admin"
                  ariaLabel="Font Family"
                  className="font-mono"
                  value={config.fontFamily}
                  onChange={(val) =>
                    setConfig({
                      ...config,
                      fontFamily: val as EventCertificateConfig['fontFamily'],
                    })
                  }
                  options={[
                    { value: 'Space Grotesk', label: 'Space Grotesk' },
                    { value: 'Inter', label: 'Inter' },
                    { value: 'Lora', label: 'Lora (Serif)' },
                    { value: 'JetBrains Mono', label: 'JetBrains Mono' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  Font Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.fontColor}
                    onChange={(e) => setConfig({ ...config, fontColor: e.target.value })}
                    className="h-9 w-12 bg-[#0A0B0F] border border-rule cursor-pointer"
                  />
                  <input
                    type="text"
                    value={config.fontColor}
                    onChange={(e) => setConfig({ ...config, fontColor: e.target.value })}
                    className="w-full px-2.5 py-2 bg-[#0A0B0F] border border-rule text-xs font-mono text-offwhite"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  Font Size ({config.fontSize}px @ 1920w)
                </label>
                <input
                  type="range"
                  min={20}
                  max={120}
                  value={config.fontSize}
                  onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                  className="w-full accent-[#EA580C]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  QR Size ({config.qrSize}% width)
                </label>
                <input
                  type="range"
                  min={5}
                  max={25}
                  step={0.5}
                  value={config.qrSize}
                  onChange={(e) => setConfig({ ...config, qrSize: Number(e.target.value) })}
                  className="w-full accent-[#EA580C]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              <div>
                <label className="text-[11px] text-muted">Name X / Y (%)</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={100}
                    value={config.nameX}
                    onChange={(e) => setConfig({ ...config, nameX: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={100}
                    value={config.nameY}
                    onChange={(e) => setConfig({ ...config, nameY: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted">QR X / Y (%)</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={100}
                    value={config.qrX}
                    onChange={(e) => setConfig({ ...config, qrX: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={100}
                    value={config.qrY}
                    onChange={(e) => setConfig({ ...config, qrY: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                Eligibility Rule
              </label>
              <SelectDropdown
                variant="admin"
                ariaLabel="Eligibility Rule"
                className="font-mono"
                value={config.eligibility}
                onChange={(val) =>
                  setConfig({
                    ...config,
                    eligibility: val as EventCertificateConfig['eligibility'],
                  })
                }
                options={[
                  { value: 'checked_in_members', label: 'Checked-in members only' },
                  { value: 'checked_in_teams', label: 'All members of checked-in teams' },
                  { value: 'verified_teams', label: 'All verified/free registered teams' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  Issuer Name
                </label>
                <input
                  type="text"
                  value={config.issuerName}
                  onChange={(e) => setConfig({ ...config, issuerName: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-xs font-mono text-offwhite"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                  Issue Date Override (optional)
                </label>
                <input
                  type="date"
                  value={config.issueDate}
                  onChange={(e) => setConfig({ ...config, issueDate: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-xs font-mono text-offwhite"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-muted mb-1">
                Public Note on /certificate
              </label>
              <textarea
                rows={2}
                value={config.publicNote}
                onChange={(e) => setConfig({ ...config, publicNote: e.target.value })}
                placeholder="Optional instructions for participants..."
                className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-xs font-mono text-offwhite"
              />
            </div>

            {/* Additional Participant Fields (College Name, Team, Track, etc.) */}
            <div className="pt-4 border-t border-rule space-y-3">
              <div>
                <div className="font-mono text-xs uppercase font-bold text-offwhite">
                  Additional Participant Details
                </div>
                <p className="font-mono text-[11px] text-muted mt-0.5">
                  Toggle fields like College Name, click Place, then click anywhere on the canvas.
                </p>
              </div>
              <div className="space-y-2">
                {(config.extraFields || []).map((field: CertificateOverlayField) => {
                  const updateField = (patch: Partial<CertificateOverlayField>) => {
                    const nextFields = (config.extraFields || []).map((f) =>
                      f.key === field.key ? { ...f, ...patch } : f
                    );
                    setConfig({ ...config, extraFields: nextFields });
                  };

                  return (
                    <div
                      key={field.key}
                      className={`p-3 border ${
                        field.enabled
                          ? 'border-signal/50 bg-[#0A0B0F]'
                          : 'border-rule bg-[#0A0B0F]/60'
                      } space-y-2.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer font-mono text-xs text-offwhite">
                          <input
                            type="checkbox"
                            checked={field.enabled}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              updateField({ enabled });
                              if (enabled) setPlacementMode(field.key);
                              else if (placementMode === field.key) setPlacementMode('name');
                            }}
                            className="w-4 h-4 accent-[#EA580C]"
                          />
                          <span>{field.label}</span>
                        </label>
                        {field.enabled && (
                          <button
                            type="button"
                            onClick={() =>
                              setPlacementMode(placementMode === field.key ? null : field.key)
                            }
                            className={`px-2 py-1 border font-mono text-[10px] uppercase ${
                              placementMode === field.key
                                ? 'bg-signal text-signal-ink border-signal font-bold'
                                : 'border-rule text-muted hover:text-offwhite'
                            }`}
                          >
                            {placementMode === field.key ? 'Placing...' : 'Place'}
                          </button>
                        )}
                      </div>

                      {field.enabled && (
                        <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                          <div>
                            <label className="text-muted block mb-0.5">
                              Size ({field.fontSize}px)
                            </label>
                            <input
                              type="range"
                              min={12}
                              max={90}
                              value={field.fontSize}
                              onChange={(e) =>
                                updateField({ fontSize: Number(e.target.value) })
                              }
                              className="w-full accent-[#EA580C]"
                            />
                          </div>
                          <div>
                            <label className="text-muted block mb-0.5">Color</label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={field.fontColor}
                                onChange={(e) => updateField({ fontColor: e.target.value })}
                                className="h-7 w-9 bg-[#12141C] border border-rule cursor-pointer"
                              />
                              <input
                                type="text"
                                value={field.fontColor}
                                onChange={(e) => updateField({ fontColor: e.target.value })}
                                className="w-full px-2 py-1 bg-[#12141C] border border-rule text-offwhite"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-muted block mb-0.5">Prefix (optional)</label>
                            <input
                              type="text"
                              value={field.prefix || ''}
                              onChange={(e) => updateField({ prefix: e.target.value })}
                              placeholder="e.g. of "
                              className="w-full px-2 py-1 bg-[#12141C] border border-rule text-offwhite"
                            />
                          </div>
                          <div>
                            <label className="text-muted block mb-0.5">Preview Text</label>
                            <input
                              type="text"
                              value={sampleFieldValues[field.key]}
                              onChange={(e) =>
                                setSampleFieldValues({
                                  ...sampleFieldValues,
                                  [field.key]: e.target.value,
                                })
                              }
                              className="w-full px-2 py-1 bg-[#12141C] border border-rule text-offwhite"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="border border-rule bg-[#12141C] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-xs text-offwhite">
                <MousePointerClick className="w-4 h-4 text-signal" />
                <span>Click canvas to place:</span>
                <button
                  type="button"
                  onClick={() => setPlacementMode(placementMode === 'name' ? null : 'name')}
                  className={`px-2.5 py-1 border text-[11px] ${
                    placementMode === 'name'
                      ? 'bg-signal text-signal-ink border-signal font-bold'
                      : 'border-rule text-muted'
                  }`}
                >
                  Name Center
                </button>
                <button
                  type="button"
                  onClick={() => setPlacementMode(placementMode === 'qr' ? null : 'qr')}
                  className={`px-2.5 py-1 border text-[11px] ${
                    placementMode === 'qr'
                      ? 'bg-signal text-signal-ink border-signal font-bold'
                      : 'border-rule text-muted'
                  }`}
                >
                  QR Center
                </button>
              </div>
              <input
                type="text"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                aria-label="Preview sample participant name"
                className="px-2.5 py-1 bg-[#0A0B0F] border border-rule font-mono text-xs text-offwhite w-48"
              />
            </div>

            <CertificateCanvas
              config={config}
              participantName={sampleName}
              fieldValues={sampleFieldValues}
              verifyUrl="https://marvelzhack.vercel.app/verify/HACKX-CERT-000001?token=preview"
              placementMode={placementMode}
              onPlaceCoordinate={(x, y) => {
                if (placementMode === 'name') {
                  setConfig({ ...config, nameX: x, nameY: y });
                } else if (placementMode === 'qr') {
                  setConfig({ ...config, qrX: x, qrY: y });
                } else if (placementMode) {
                  const nextFields = (config.extraFields || []).map((f) =>
                    f.key === placementMode ? { ...f, x, y } : f
                  );
                  setConfig({ ...config, extraFields: nextFields });
                }
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 2: Participants & Chunked Dispatch */}
      {tab === 'participants' && (
        <div className="space-y-4">
          <div className="border border-rule bg-[#12141C] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, team, cert ID..."
                className="px-3 py-2 bg-[#0A0B0F] border border-rule font-mono text-xs text-offwhite w-64"
              />
              <SelectDropdown
                variant="admin"
                ariaLabel="Filter certificate records"
                className="min-w-[200px] font-mono"
                value={filter}
                onChange={(val) => setFilter(val as typeof filter)}
                options={[
                  { value: 'all', label: `All (${data.certificates.length})` },
                  { value: 'pending', label: `Pending Email (${data.stats.emailsPending})` },
                  { value: 'sent', label: `Email Sent (${data.stats.emailsSent})` },
                  { value: 'failed', label: `Email Failed (${data.stats.emailsFailed})` },
                  { value: 'revoked', label: `Revoked (${data.stats.revokedCount})` },
                  { value: 'ineligible', label: `Ineligible Flagged (${data.stats.ineligibleFlagged})` },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={dispatching || data.stats.emailsPending === 0}
                onClick={() => runChunkedDispatch('unsent')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Send Unsent ({data.stats.emailsPending})</span>
              </button>
              <button
                type="button"
                disabled={dispatching || data.stats.emailsFailed === 0}
                onClick={() => runChunkedDispatch('failed')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-offwhite hover:border-signal disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Failed ({data.stats.emailsFailed})</span>
              </button>
              {dispatching && (
                <button
                  type="button"
                  onClick={() => {
                    cancelDispatchRef.current = true;
                  }}
                  className="min-h-[40px] px-3 border border-red-500/40 bg-red-500/10 font-mono text-xs text-red-300"
                >
                  Cancel
                </button>
              )}
              <a
                href={`${apiBase}/export${querySuffix}`}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border border-rule bg-[#0A0B0F] font-mono text-xs text-offwhite hover:border-signal"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </a>
            </div>
          </div>

          {dispatchStatus && (
            <div className="p-3 border border-signal/40 bg-signal/10 font-mono text-xs text-offwhite flex items-center justify-between">
              <span>
                Batch ({dispatchStatus.mode}): {dispatchStatus.sent} sent, {dispatchStatus.failed}{' '}
                failed, {dispatchStatus.remaining} remaining
              </span>
              {dispatching && <Loader2 className="w-4 h-4 animate-spin text-signal" />}
            </div>
          )}

          <div className="border border-rule bg-[#12141C] overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-rule text-[11px] uppercase text-muted bg-[#0A0B0F]">
                  <th className="p-3">Participant</th>
                  <th className="p-3">Team</th>
                  <th className="p-3">Cert ID</th>
                  <th className="p-3">Downloads</th>
                  <th className="p-3">Email</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filteredCerts.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02]">
                    <td className="p-3">
                      <div className="font-semibold text-offwhite">{c.memberName}</div>
                      <div className="text-[11px] text-muted">{c.memberEmail}</div>
                      {c.currentlyIneligible && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px]">
                          Issued, currently ineligible
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="text-offwhite">{c.teamName}</div>
                      <div className="text-[11px] text-muted">
                        {c.teamCode} &middot; {c.track}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="text-offwhite">{c.certId}</span>
                      {c.revoked && (
                        <div className="text-[10px] text-red-400 uppercase mt-0.5">REVOKED</div>
                      )}
                    </td>
                    <td className="p-3 text-offwhite">{c.downloadCount}</td>
                    <td className="p-3">
                      {c.emailStatus === 'sent' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                        </span>
                      ) : c.emailStatus === 'failed' ? (
                        <span className="text-red-400" title={c.emailLastError || ''}>
                          Failed
                        </span>
                      ) : c.emailStatus === 'sending' ? (
                        <span className="text-signal">Sending...</span>
                      ) : (
                        <span className="text-muted">Not sent</span>
                      )}
                    </td>
                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                      {!c.revoked && (
                        <button
                          type="button"
                          onClick={() => handleSingleEmail(c.id)}
                          className="px-2.5 py-1 border border-rule hover:border-signal text-offwhite text-[11px]"
                        >
                          {c.emailStatus === 'sent' ? 'Resend' : 'Send'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleRevoke(c)}
                        className={`px-2.5 py-1 border text-[11px] ${
                          c.revoked
                            ? 'border-emerald-500/40 text-emerald-300'
                            : 'border-red-500/40 text-red-300'
                        }`}
                      >
                        {c.revoked ? (
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Reinstate
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> Revoke
                          </span>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredCerts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted">
                      No matching certificate records.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Email Template (Admin Only) & Audit Logs */}
      {tab === 'audit' && (
        <div className="space-y-6">
          {role === 'admin' && data.emailTemplate && (
            <div className="border border-rule bg-[#12141C] p-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-grotesk text-lg font-bold text-offwhite">
                    Certificate Notification Email Template
                  </h2>
                  <p className="font-mono text-xs text-muted">
                    Placeholders: {'{{memberName}}'}, {'{{teamName}}'}, {'{{eventName}}'},{' '}
                    {'{{ticketLink}}'} (links to /certificate?event=...)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  disabled={saving}
                  className="px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase"
                >
                  Save Template
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
                <div>
                  <label className="block text-muted mb-1">Subject</label>
                  <input
                    type="text"
                    value={emailTpl.subject}
                    onChange={(e) => setEmailTpl({ ...emailTpl, subject: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">Heading</label>
                  <input
                    type="text"
                    value={emailTpl.heading}
                    onChange={(e) => setEmailTpl({ ...emailTpl, heading: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                  />
                </div>
              </div>
              <div className="font-mono text-xs">
                <label className="block text-muted mb-1">Body (Markdown)</label>
                <textarea
                  rows={5}
                  value={emailTpl.bodyMarkdown}
                  onChange={(e) => setEmailTpl({ ...emailTpl, bodyMarkdown: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
              <div className="font-mono text-xs">
                <label className="block text-muted mb-1">Footer Text</label>
                <input
                  type="text"
                  value={emailTpl.footerText}
                  onChange={(e) => setEmailTpl({ ...emailTpl, footerText: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                />
              </div>
            </div>
          )}

          <div className="border border-rule bg-[#12141C] overflow-x-auto">
            <div className="p-4 border-b border-rule font-grotesk font-bold text-base text-offwhite">
              Recent Certificate Audit Logs
            </div>
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-rule text-[11px] uppercase text-muted bg-[#0A0B0F]">
                  <th className="p-3">Time</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="p-3 text-muted whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3 text-offwhite">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="p-3 text-signal">{log.action}</td>
                    <td className="p-3 text-muted">{log.details}</td>
                  </tr>
                ))}
                {data.auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-muted">
                      No audit events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
