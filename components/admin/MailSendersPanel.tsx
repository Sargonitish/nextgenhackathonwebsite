'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';

interface SenderItem {
  slot: number;
  label: string;
  email: string;
  host: string;
  port: number;
  sentLast24h: number;
  dailyLimit: number;
  status: 'active' | 'standby' | 'limit_reached' | 'cooldown' | 'broken';
  broken: boolean;
  cooldownUntil: string | null;
  lastError: string | null;
}

interface SendersStatusPayload {
  senders: SenderItem[];
  activeSenderEmail: string | null;
  autoFailover: boolean;
  dailyLimit: number;
  totalSentLast24h: number;
  totalCapacity24h: number;
}

export default function MailSendersPanel({ eventId }: { eventId?: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SendersStatusPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingEmail, setTestingEmail] = useState<string | null>(null);
  const [testRecipient, setTestRecipient] = useState('');
  const [dailyLimitInput, setDailyLimitInput] = useState(450);

  const loadSenders = useCallback(async () => {
    setLoading(true);
    try {
      const url = eventId
        ? `/api/admin/emails/senders?event=${encodeURIComponent(eventId)}`
        : '/api/admin/emails/senders';
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load mail senders');
      }
      setData(json);
      setDailyLimitInput(json.dailyLimit || 450);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load mail senders');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadSenders();
  }, [loadSenders]);

  const updateConfig = async (patch: {
    activeSenderEmail?: string;
    autoFailover?: boolean;
    dailyLimit?: number;
  }) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/emails/senders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_config',
          eventId: eventId || undefined,
          ...patch,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update sender settings');
        return;
      }
      setData(json);
      toast.success('Sender configuration updated');
    } catch {
      toast.error('Network error updating sender settings');
    } finally {
      setSaving(false);
    }
  };

  const handleClearState = async (senderEmail: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/emails/senders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'clear_state',
          eventId: eventId || undefined,
          senderEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to clear cooldown');
        return;
      }
      setData(json);
      toast.success(`Cleared cooldown/broken state for ${senderEmail}`);
    } catch {
      toast.error('Network error clearing sender state');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSender = async (senderEmail: string) => {
    const recipient = testRecipient.trim();
    if (!recipient) {
      toast.error('Enter a recipient email address above before testing a sender.');
      return;
    }
    setTestingEmail(senderEmail);
    try {
      const res = await fetch('/api/admin/emails/senders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          senderEmail,
          testEmail: recipient,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || `Test failed for ${senderEmail}`);
      } else {
        toast.success(json.message || `Test sent from ${senderEmail}`);
      }
      await loadSenders();
    } catch {
      toast.error('Network error testing sender');
    } finally {
      setTestingEmail(null);
    }
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-neutral-400 font-mono text-xs flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-primary" />
        Loading SMTP sender pool...
      </div>
    );
  }

  const senders = data?.senders || [];
  const brokenSenders = senders.filter((s) => s.broken);

  return (
    <div className="space-y-6 font-mono text-xs">
      {/* Broken Sender Alert */}
      {brokenSenders.length > 0 && (
        <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-red-300">
              {brokenSenders.length} sender account(s) failed authentication
            </div>
            <p className="text-[11px] text-red-200/80">
              {brokenSenders.map((s) => s.email).join(', ')} marked broken. Check App Password in Vercel Environment Variables, redeploy, then click Clear Cooldown / Reset.
            </p>
          </div>
        </div>
      )}

      {/* Pool Overview & Global Controls */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              Multi-Sender Pool (Rolling 24h Across All Events)
            </h2>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Total sent in last 24h: <strong className="text-primary">{data?.totalSentLast24h ?? 0}</strong> /{' '}
              <strong>{data?.totalCapacity24h ?? 0}</strong> recipients across {senders.length} configured sender(s).
            </p>
          </div>
          <button
            type="button"
            onClick={loadSenders}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-white/10 bg-black/30 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(data?.autoFailover ?? true)}
              disabled={saving}
              onChange={(e) => updateConfig({ autoFailover: e.target.checked })}
              className="mt-0.5 accent-[#EA580C]"
            />
            <div>
              <div className="font-bold text-white">Auto-Failover Enabled</div>
              <div className="text-[11px] text-neutral-400">
                Automatically switch to the next healthy sender on quota limit, auth error, or temp failure.
              </div>
            </div>
          </label>

          <div className="space-y-1">
            <label className="block text-neutral-300">Per-Sender 24h Recipient Limit</label>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={2000}
                value={dailyLimitInput}
                onChange={(e) => setDailyLimitInput(Number(e.target.value) || 450)}
                className="w-28 px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => updateConfig({ dailyLimit: dailyLimitInput })}
                className="px-3 py-2 rounded-lg bg-primary text-black font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                Save Limit
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-neutral-300">Test Recipient Email (Failover OFF)</label>
            <input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white placeholder:text-neutral-500"
            />
          </div>
        </div>
      </div>

      {/* Configured Senders List */}
      {senders.length === 0 ? (
        <div className="p-6 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">No SMTP senders configured</div>
            <p className="text-[11px] mt-1">
              Add <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, and <code>SMTP_PASS</code> in Vercel Environment Variables.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {senders.map((s) => {
            const pct = Math.min(100, Math.round((s.sentLast24h / Math.max(1, s.dailyLimit)) * 100));
            const isSelectedActive = s.email.toLowerCase() === (data?.activeSenderEmail || '').toLowerCase();

            const badgeClass =
              s.status === 'active'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : s.status === 'standby'
                ? 'bg-white/10 text-neutral-300 border-white/15'
                : s.status === 'limit_reached'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : s.status === 'cooldown'
                ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                : 'bg-red-500/20 text-red-300 border-red-500/40';

            const statusLabel =
              s.status === 'active'
                ? 'Active'
                : s.status === 'standby'
                ? 'Standby'
                : s.status === 'limit_reached'
                ? 'Limit Reached'
                : s.status === 'cooldown'
                ? 'Cooldown'
                : 'Broken';

            return (
              <div
                key={s.email}
                className={`p-5 rounded-xl border bg-[#12121c] space-y-3.5 ${
                  isSelectedActive ? 'border-primary/60' : 'border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-neutral-300">
                        Slot #{s.slot}
                      </span>
                      <span className="font-bold text-white truncate">{s.label}</span>
                    </div>
                    <div className="text-primary font-bold truncate mt-1">{s.email}</div>
                    <div className="text-[11px] text-neutral-500">
                      {s.host}:{s.port}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${badgeClass}`}>
                    {statusLabel}
                  </span>
                </div>

                {/* Rolling 24h Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-neutral-400">
                    <span>Rolling 24h recipients</span>
                    <span>
                      <strong className="text-white">{s.sentLast24h}</strong> / {s.dailyLimit} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        pct >= 95 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-400' : 'bg-primary'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {s.cooldownUntil && (
                  <div className="text-[11px] text-orange-300">
                    Cooldown until: {new Date(s.cooldownUntil).toLocaleString('en-IN')}
                  </div>
                )}
                {s.lastError && (
                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-200 break-words">
                    Last error: {s.lastError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isSelectedActive ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => updateConfig({ activeSenderEmail: s.email })}
                      className="px-3 py-1.5 rounded-lg bg-primary text-black font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      Set Active
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Selected Primary
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={testingEmail !== null}
                    onClick={() => handleTestSender(s.email)}
                    className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingEmail === s.email ? 'Testing...' : 'Test (No Failover)'}
                  </button>

                  {(s.broken || s.cooldownUntil || s.lastError) && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleClearState(s.email)}
                      className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Clear Cooldown
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Step-by-Step Setup Instructions */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-3">
        <h3 className="text-sm font-bold text-white">How to Add Extra Sending Mail IDs (Up to 10)</h3>
        <ol className="list-decimal list-inside space-y-2 text-[11px] text-neutral-300 leading-relaxed">
          <li>
            On each extra Gmail account, enable <strong>2-Step Verification</strong> in Google Account Security, then open <strong>App Passwords</strong> and create a 16-character App Password (remove spaces).
          </li>
          <li>
            In <strong>Vercel -&gt; Project Settings -&gt; Environment Variables</strong>, add <code>SMTP_USER_2</code> and <code>SMTP_PASS_2</code> (and optionally <code>SMTP_LABEL_2</code>). Host and port inherit <code>SMTP_HOST</code> / <code>SMTP_PORT</code> automatically unless you set <code>SMTP_HOST_2</code> / <code>SMTP_PORT_2</code>.
          </li>
          <li>
            Repeat with <code>_3</code> through <code>_10</code> if you need more capacity (each Gmail account adds ~450 recipients per rolling 24 hours).
          </li>
          <li>
            Redeploy on Vercel, return here, enter your email in <strong>Test Recipient Email</strong>, and click <strong>Test (No Failover)</strong> on each new sender.
          </li>
        </ol>
      </div>
    </div>
  );
}
