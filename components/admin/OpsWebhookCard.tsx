'use client';

import { useEffect, useState } from 'react';
import { BellRing, Save, Send, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { OpsWebhookConfig } from '@/db/schema';

const EMPTY_CFG: OpsWebhookConfig = {
  enabled: false,
  webhookUrl: '',
  events: {
    teamRegistered: true,
    paymentSubmitted: true,
    helpTicketOpened: true,
    lowSmtpQuota: true,
  },
};

export default function OpsWebhookCard({ eventId }: { eventId: string }) {
  const [config, setConfig] = useState<OpsWebhookConfig>(EMPTY_CFG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const url = eventId
          ? `/api/admin/ops-webhook?event=${encodeURIComponent(eventId)}`
          : '/api/admin/ops-webhook';
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok && active) {
          const data = await res.json();
          if (data.config) setConfig(data.config);
        }
      } catch {
        // Non-blocking
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/ops-webhook', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: eventId || undefined, config }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to save webhook settings');
        return;
      }
      if (data.config) setConfig(data.config);
      toast.success('Discord / Slack Live Ops Webhook saved.');
    } catch {
      toast.error('Network error saving webhook settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!config.webhookUrl.trim()) {
      toast.error('Enter a Discord or Slack webhook URL first.');
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/admin/ops-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          webhookUrl: config.webhookUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Test alert failed');
        return;
      }
      toast.success(data.message || 'Test alert delivered!');
    } catch {
      toast.error('Network error sending test alert');
    } finally {
      setTesting(false);
    }
  };

  if (loading) return null;

  return (
    <div className="p-6 rounded-xl border border-white/10 bg-[#12121c] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-mono font-bold text-base text-white flex items-center gap-2">
            <BellRing className="w-4 h-4 text-primary" aria-hidden="true" />
            Discord / Slack Live Ops Webhook
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Stream real-time organizer alerts to a private Discord or Slack channel without exposing any internal secrets or passwords.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer font-mono text-xs text-white">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="w-4 h-4 accent-primary"
          />
          <span>{config.enabled ? 'Alerts Enabled' : 'Alerts Off'}</span>
        </label>
      </div>

      <div className="space-y-2">
        <label className="block font-mono text-xs uppercase text-neutral-400">
          Webhook URL (Discord or Slack HTTPS only)
        </label>
        <input
          type="url"
          value={config.webhookUrl}
          onChange={(e) => setConfig((prev) => ({ ...prev, webhookUrl: e.target.value }))}
          placeholder="https://discord.com/api/webhooks/... or https://hooks.slack.com/services/..."
          className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/10 text-white font-mono text-xs focus:border-primary focus:outline-none"
        />
        <p className="text-[11px] text-neutral-500 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          Stored server-only and never returned by public APIs.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {(
          [
            { key: 'teamRegistered', label: 'New Team Registered' },
            { key: 'paymentSubmitted', label: 'UPI Payment Submitted for Review' },
            { key: 'helpTicketOpened', label: 'Mentor / Table Help Ticket Opened' },
            { key: 'lowSmtpQuota', label: 'SMTP Daily Limit / Failover Warning' },
          ] as const
        ).map((item) => (
          <label
            key={item.key}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-white/10 bg-black/30 font-mono text-xs text-neutral-200 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={config.events[item.key]}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  events: { ...prev.events, [item.key]: e.target.checked },
                }))
              }
              className="w-4 h-4 accent-primary"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-primary text-black font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Webhook Settings'}
        </button>
        <button
          type="button"
          onClick={handleTest}
          disabled={testing || !config.webhookUrl.trim()}
          className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-white font-mono text-xs uppercase inline-flex items-center gap-1.5 hover:border-primary disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          {testing ? 'Sending...' : 'Send Test Alert'}
        </button>
      </div>
    </div>
  );
}
