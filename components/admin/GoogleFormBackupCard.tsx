'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  DatabaseBackup,
  RefreshCw,
  Save,
  Send,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { GoogleFormBackupConfig } from '@/db/schema';
import {
  DEFAULT_GOOGLE_FORM_BACKUP,
  parsePrefilledGoogleFormUrl,
} from '@/lib/googleFormShared';

const REG_FIELD_LABELS: Array<{
  key: keyof GoogleFormBackupConfig['registrationForm']['fields'];
  label: string;
  hints: string[];
}> = [
  { key: 'teamId', label: 'Team ID', hints: ['team_id', 'teamid', 'team id'] },
  { key: 'teamName', label: 'Team Name', hints: ['team_name', 'teamname', 'team name'] },
  { key: 'track', label: 'Track', hints: ['track'] },
  { key: 'leaderName', label: 'Leader Name', hints: ['leader_name', 'leadername', 'leader name'] },
  { key: 'leaderEmail', label: 'Leader Email', hints: ['leader_email', 'leaderemail', 'email'] },
  { key: 'leaderPhone', label: 'Leader Phone', hints: ['leader_phone', 'leaderphone', 'phone', 'mobile'] },
  { key: 'college', label: 'College', hints: ['college', 'institution'] },
  { key: 'memberCount', label: 'Member Count', hints: ['member_count', 'count', 'size'] },
  { key: 'membersSummary', label: 'All Members Summary', hints: ['members', 'roster', 'members_summary'] },
  { key: 'paymentStatus', label: 'Payment Status', hints: ['payment_status', 'payment status'] },
  { key: 'paymentAmount', label: 'Payment Amount', hints: ['payment_amount', 'amount', 'fee'] },
  { key: 'paymentRef', label: 'UTR / Payment Ref', hints: ['payment_ref', 'utr', 'ref'] },
  { key: 'registeredAt', label: 'Registered At (IST)', hints: ['registered_at', 'timestamp', 'date'] },
  { key: 'rawJson', label: 'Raw JSON (Optional)', hints: ['raw_json', 'json'] },
];

const LOG_FIELD_LABELS: Array<{
  key: keyof GoogleFormBackupConfig['logsForm']['fields'];
  label: string;
  hints: string[];
}> = [
  { key: 'timestamp', label: 'Timestamp (IST)', hints: ['timestamp', 'time', 'date'] },
  { key: 'eventName', label: 'Event Name', hints: ['event', 'event_name'] },
  { key: 'category', label: 'Category', hints: ['category', 'type'] },
  { key: 'action', label: 'Action', hints: ['action'] },
  { key: 'actor', label: 'Actor', hints: ['actor', 'user', 'by'] },
  { key: 'target', label: 'Target / Team ID', hints: ['target', 'team'] },
  { key: 'status', label: 'Status', hints: ['status', 'result'] },
  { key: 'details', label: 'Details', hints: ['details', 'message', 'payload'] },
];

const LOG_CATEGORIES: Array<{
  key: keyof GoogleFormBackupConfig['logsForm']['categories'];
  label: string;
}> = [
  { key: 'registrations', label: 'Registrations' },
  { key: 'payments', label: 'Payments' },
  { key: 'checkins', label: 'Check-ins' },
  { key: 'logins', label: 'Staff Logins' },
  { key: 'emails', label: 'Emails' },
  { key: 'certificates', label: 'Certificates' },
  { key: 'reviews', label: 'Reviews' },
];

export default function GoogleFormBackupCard({ eventId }: { eventId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<'reg' | 'log' | null>(null);
  const [backfilling, setBackfilling] = useState(false);
  const [totalTeams, setTotalTeams] = useState(0);
  const [totalSynced, setTotalSynced] = useState(0);
  const [config, setConfig] = useState<GoogleFormBackupConfig>(DEFAULT_GOOGLE_FORM_BACKUP);
  const [regPrefillInput, setRegPrefillInput] = useState('');
  const [logPrefillInput, setLogPrefillInput] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const url = eventId
        ? `/api/admin/backup/google-form?event=${encodeURIComponent(eventId)}`
        : '/api/admin/backup/google-form';
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setConfig(json.config || DEFAULT_GOOGLE_FORM_BACKUP);
        setTotalTeams(json.totalTeams || 0);
        setTotalSynced(json.totalSynced || 0);
      }
    } catch {
      toast.error('Failed to load Google Form backup configuration');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleExtractReg = () => {
    const parsed = parsePrefilledGoogleFormUrl(regPrefillInput);
    if (!parsed.ok || !parsed.formResponseUrl) {
      toast.error(parsed.error || 'Invalid Google Form pre-filled link');
      return;
    }
    const nextFields = { ...config.registrationForm.fields };
    const entries = parsed.entries || [];
    entries.forEach((item, idx) => {
      const sample = item.sampleValue.toLowerCase();
      const matched = REG_FIELD_LABELS.find((f) =>
        f.hints.some((h) => sample.includes(h))
      );
      if (matched) {
        nextFields[matched.key] = item.entryId;
      } else if (REG_FIELD_LABELS[idx]) {
        nextFields[REG_FIELD_LABELS[idx].key] = item.entryId;
      }
    });
    setConfig((prev) => ({
      ...prev,
      registrationForm: {
        ...prev.registrationForm,
        formUrl: parsed.formResponseUrl!,
        fields: nextFields,
      },
    }));
    toast.success(`Extracted Registration Form URL and ${entries.length} field ID(s)`);
  };

  const handleExtractLog = () => {
    const parsed = parsePrefilledGoogleFormUrl(logPrefillInput);
    if (!parsed.ok || !parsed.formResponseUrl) {
      toast.error(parsed.error || 'Invalid Google Form pre-filled link');
      return;
    }
    const nextFields = { ...config.logsForm.fields };
    const entries = parsed.entries || [];
    entries.forEach((item, idx) => {
      const sample = item.sampleValue.toLowerCase();
      const matched = LOG_FIELD_LABELS.find((f) =>
        f.hints.some((h) => sample.includes(h))
      );
      if (matched) {
        nextFields[matched.key] = item.entryId;
      } else if (LOG_FIELD_LABELS[idx]) {
        nextFields[LOG_FIELD_LABELS[idx].key] = item.entryId;
      }
    });
    setConfig((prev) => ({
      ...prev,
      logsForm: {
        ...prev.logsForm,
        formUrl: parsed.formResponseUrl!,
        fields: nextFields,
      },
    }));
    toast.success(`Extracted Logs Form URL and ${entries.length} field ID(s)`);
  };

  const handleSave = async () => {
    if (!eventId) {
      toast.error('No event edition selected');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'googleFormBackup', data: config }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save Google Form backup settings');
        return;
      }
      if (json.event?.settings?.googleFormBackup) {
        setConfig(json.event.settings.googleFormBackup);
      }
      toast.success('Google Form backup settings saved');
    } catch {
      toast.error('Network error saving backup settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (kind: 'reg' | 'log') => {
    setTesting(kind);
    try {
      const res = await fetch('/api/admin/backup/google-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: kind === 'reg' ? 'test_registration' : 'test_log',
          eventId: eventId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Test submission failed');
        return;
      }
      toast.success(json.message);
    } catch {
      toast.error('Network error running test submission');
    } finally {
      setTesting(null);
    }
  };

  const handleBackfill = async () => {
    setBackfilling(true);
    let cursor: string | undefined = undefined;
    let totalSentNow = 0;
    let totalFailedNow = 0;

    try {
      while (true) {
        const res: Response = await fetch('/api/admin/backup/google-form', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'backfill_teams',
            eventId: eventId || undefined,
            afterTeamId: cursor,
            batchSize: 10,
          }),
        });
        const json: {
          error?: string;
          syncedInBatch?: number;
          failedInBatch?: number;
          totalTeams?: number;
          totalSynced?: number;
          nextCursor?: string | null;
        } = await res.json();

        if (!res.ok) {
          toast.error(json.error || 'Backfill failed');
          break;
        }

        totalSentNow += json.syncedInBatch ?? 0;
        totalFailedNow += json.failedInBatch ?? 0;
        if (typeof json.totalTeams === 'number') setTotalTeams(json.totalTeams);
        if (typeof json.totalSynced === 'number') setTotalSynced(json.totalSynced);

        if (!json.nextCursor) break;
        cursor = json.nextCursor;
      }

      if (totalSentNow === 0 && totalFailedNow === 0) {
        toast.info('All existing teams are already synced to Google Form.');
      } else {
        toast.success(`Backfill complete: ${totalSentNow} synced, ${totalFailedNow} failed.`);
      }
    } catch {
      toast.error('Network error during backfill');
    } finally {
      setBackfilling(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#12141C] p-6 font-mono text-xs text-neutral-400">
        Loading Google Form live mirror configuration...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-[#12141C] p-6 space-y-6 font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <DatabaseBackup className="w-5 h-5 text-primary" />
            Google Form Live Mirror (Registrations &amp; Activity Logs)
          </h2>
          <p className="text-[11px] text-neutral-400 mt-1">
            This is a live mirror for reference, <strong>not</strong> a restorable backup. Keep Neon database exports as well.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2 rounded-lg bg-primary text-black font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer self-start"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Backup Config
        </button>
      </div>

      {/* Form Setup Rules */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-100 space-y-1.5 text-[11px]">
        <div className="font-bold flex items-center gap-1.5 text-amber-300">
          <AlertTriangle className="w-4 h-4" />
          Required Google Form Settings
        </div>
        <ul className="list-disc list-inside space-y-1 text-amber-100/90">
          <li>Single page, short-answer or paragraph fields only (no file uploads or multiple pages).</li>
          <li>No required sign-in: turn OFF &quot;Limit to 1 response&quot; and verified email collection.</li>
          <li>Restrict access to your Google Form and linked Google Sheet since they hold participant personal data.</li>
          <li>In Google Forms, click <strong>More -&gt; Get pre-filled link</strong>, type sample labels (like <code>TEAM_ID</code>, <code>TEAM_NAME</code>), copy the link, and paste it below. Never paste an <code>/edit</code> URL.</li>
        </ul>
      </div>

      {/* Master Toggle */}
      <label className="flex items-center gap-3 p-3.5 rounded-xl border border-white/10 bg-black/30 cursor-pointer">
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
          className="w-4 h-4 accent-[#EA580C]"
        />
        <div>
          <div className="font-bold text-white">Enable Google Form Live Mirror</div>
          <div className="text-[11px] text-neutral-400">
            Non-blocking background sync via Vercel waitUntil (failures never block registrations or check-ins).
          </div>
        </div>
      </label>

      {/* 1. Registration Form */}
      <div className="p-4 rounded-xl border border-white/10 bg-black/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={config.registrationForm.enabled}
              onChange={(e) =>
                setConfig({
                  ...config,
                  registrationForm: { ...config.registrationForm, enabled: e.target.checked },
                })
              }
              className="accent-[#EA580C]"
            />
            <span>1. Registrations Mirror Form</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-neutral-400">
              Synced: <strong className="text-primary">{totalSynced}</strong> / {totalTeams} teams
            </span>
            <button
              type="button"
              disabled={testing !== null}
              onClick={() => handleTest('reg')}
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {testing === 'reg' ? 'Testing...' : 'Send [TEST] Row'}
            </button>
            <button
              type="button"
              disabled={backfilling}
              onClick={handleBackfill}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-primary font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${backfilling ? 'animate-spin' : ''}`} />
              {backfilling ? 'Backfilling...' : 'Backfill Unsynced Teams'}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={regPrefillInput}
            onChange={(e) => setRegPrefillInput(e.target.value)}
            placeholder="Paste pre-filled link (https://docs.google.com/forms/d/e/.../viewform?entry.123=TEAM_ID...)"
            className="flex-1 px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white placeholder:text-neutral-500"
          />
          <button
            type="button"
            onClick={handleExtractReg}
            className="px-3.5 py-2 rounded-lg border border-primary/50 bg-primary/10 text-primary font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Auto-Extract Fields
          </button>
        </div>

        <div>
          <label className="block text-neutral-400 mb-1">Normalized Form URL (/formResponse)</label>
          <input
            type="url"
            value={config.registrationForm.formUrl}
            onChange={(e) =>
              setConfig({
                ...config,
                registrationForm: { ...config.registrationForm, formUrl: e.target.value },
              })
            }
            placeholder="https://docs.google.com/forms/d/e/.../formResponse"
            className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {REG_FIELD_LABELS.map((f) => (
            <div key={f.key}>
              <label className="block text-[11px] text-neutral-400 mb-1">{f.label}</label>
              <input
                type="text"
                value={config.registrationForm.fields[f.key] || ''}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    registrationForm: {
                      ...config.registrationForm,
                      fields: { ...config.registrationForm.fields, [f.key]: e.target.value },
                    },
                  })
                }
                placeholder="entry.123456789"
                className="w-full px-2.5 py-1.5 rounded bg-black/40 border border-white/15 text-white placeholder:text-neutral-600"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Activity Logs Form */}
      <div className="p-4 rounded-xl border border-white/10 bg-black/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={config.logsForm.enabled}
              onChange={(e) =>
                setConfig({
                  ...config,
                  logsForm: { ...config.logsForm, enabled: e.target.checked },
                })
              }
              className="accent-[#EA580C]"
            />
            <span>2. Activity &amp; System Logs Form</span>
          </label>
          <button
            type="button"
            disabled={testing !== null}
            onClick={() => handleTest('log')}
            className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {testing === 'log' ? 'Testing...' : 'Send [TEST] Log Row'}
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          {LOG_CATEGORIES.map((cat) => (
            <label key={cat.key} className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.logsForm.categories[cat.key]}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    logsForm: {
                      ...config.logsForm,
                      categories: { ...config.logsForm.categories, [cat.key]: e.target.checked },
                    },
                  })
                }
                className="accent-[#EA580C]"
              />
              <span>{cat.label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={logPrefillInput}
            onChange={(e) => setLogPrefillInput(e.target.value)}
            placeholder="Paste pre-filled Logs Form link (https://docs.google.com/forms/d/e/.../viewform?entry.123=TIMESTAMP...)"
            className="flex-1 px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white placeholder:text-neutral-500"
          />
          <button
            type="button"
            onClick={handleExtractLog}
            className="px-3.5 py-2 rounded-lg border border-primary/50 bg-primary/10 text-primary font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Auto-Extract Fields
          </button>
        </div>

        <div>
          <label className="block text-neutral-400 mb-1">Normalized Logs Form URL (/formResponse)</label>
          <input
            type="url"
            value={config.logsForm.formUrl}
            onChange={(e) =>
              setConfig({
                ...config,
                logsForm: { ...config.logsForm, formUrl: e.target.value },
              })
            }
            placeholder="https://docs.google.com/forms/d/e/.../formResponse"
            className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {LOG_FIELD_LABELS.map((f) => (
            <div key={f.key}>
              <label className="block text-[11px] text-neutral-400 mb-1">{f.label}</label>
              <input
                type="text"
                value={config.logsForm.fields[f.key] || ''}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    logsForm: {
                      ...config.logsForm,
                      fields: { ...config.logsForm.fields, [f.key]: e.target.value },
                    },
                  })
                }
                placeholder="entry.123456789"
                className="w-full px-2.5 py-1.5 rounded bg-black/40 border border-white/15 text-white placeholder:text-neutral-600"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
