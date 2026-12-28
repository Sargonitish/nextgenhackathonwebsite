'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Mail,
  Save,
  Send,
  RotateCcw,
  History,
  RefreshCw,
  AlertTriangle,
  Monitor,
  Smartphone,
  Sun,
  Moon,
  Download,
  CheckCircle2,
  XCircle,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import ImageUpload from '@/components/admin/ImageUpload';
import SelectDropdown from '@/components/shared/SelectDropdown';
import MailSendersPanel from '@/components/admin/MailSendersPanel';

const PLACEHOLDERS = [
  'eventName',
  'teamName',
  'teamId',
  'leaderName',
  'memberName',
  'track',
  'venueName',
  'venueAddress',
  'eventDate',
  'ticketLink',
  'siteUrl',
];

const TEMPLATE_LABELS: Record<string, string> = {
  confirmation: 'Confirmation & QR Ticket',
  reminder: 'Event Day Reminder',
  waitlist: 'Waitlist / Status Update',
  update: 'Event Update',
  custom: 'Custom Broadcast',
};

interface TemplateSections {
  members: boolean;
  track: boolean;
  venue: boolean;
  date: boolean;
  qr: boolean;
  ticketLink: boolean;
  rulesNote: boolean;
}

interface EmailTemplateDoc {
  _id?: string;
  key: 'confirmation' | 'reminder' | 'waitlist' | 'update' | 'custom';
  name: string;
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  bannerImageUrl: string | null;
  rulesNoteMarkdown: string;
  sections: TemplateSections;
  version: number;
  history: {
    subject: string;
    heading: string;
    bodyMarkdown: string;
    footerText: string;
    savedAt: string;
    savedBy: string;
  }[];
}

export default function AdminEmailsPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [activeTab, setActiveTab] = useState<'editor' | 'senders' | 'logs'>('editor');
  const [loading, setLoading] = useState(true);
  const [smtpConfigured, setSmtpConfigured] = useState(true);
  const [sentToday, setSentToday] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(450);

  const [templates, setTemplates] = useState<EmailTemplateDoc[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('confirmation');
  const selectedKeyRef = useRef<string>('confirmation');
  const [sendingReminder, setSendingReminder] = useState(false);

  useEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  const handleDispatchReminder = async (windowLabel: '24h' | '1h') => {
    try {
      setSendingReminder(true);
      const dryRes = await fetch('/api/admin/emails/send-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          templateKey: 'reminder',
          filter: 'not_checked_in',
          dryRun: true,
        }),
      });
      const dryData = await dryRes.json();
      if (!dryRes.ok) {
        toast.error(dryData.error || 'Failed to estimate reminder recipients');
        return;
      }
      const targetCount = dryData.teamCount ?? 0;
      if (targetCount === 0) {
        toast.info('No un-checked-in teams matched for reminder dispatch.');
        return;
      }
      const confirmed = window.confirm(
        `Send the ${windowLabel} Event Day Reminder email to ${targetCount} registered team(s) not yet checked in?`
      );
      if (!confirmed) return;

      let totalSent = 0;
      let totalFailed = 0;
      let afterTeamId: string | undefined = undefined;
      let dailyLimitReached = false;

      while (true) {
        const sendRes: Response = await fetch('/api/admin/emails/send-bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: eventId || undefined,
            templateKey: 'reminder',
            filter: 'not_checked_in',
            dryRun: false,
            ...(afterTeamId ? { afterTeamId } : {}),
          }),
        });
        const sendData: {
          error?: string;
          sent?: number;
          failed?: number;
          remaining?: number;
          nextCursor?: string | null;
          dailyLimitReached?: boolean;
        } = await sendRes.json();
        if (!sendRes.ok) {
          toast.error(sendData.error || 'Reminder dispatch failed');
          break;
        }
        totalSent += sendData.sent ?? 0;
        totalFailed += sendData.failed ?? 0;

        if (sendData.dailyLimitReached) {
          dailyLimitReached = true;
          toast.warning('Daily email limit reached: remaining teams can be notified tomorrow.');
          break;
        }
        if (!sendData.nextCursor || (sendData.remaining ?? 0) <= 0) {
          break;
        }
        afterTeamId = sendData.nextCursor;
      }

      if (!dailyLimitReached || totalSent > 0 || totalFailed > 0) {
        toast.success(
          `${windowLabel} reminder dispatch complete: ${totalSent} sent, ${totalFailed} failed.`
        );
      }
    } catch {
      toast.error('Network error while dispatching reminders');
    } finally {
      setSendingReminder(false);
    }
  };
  const [draft, setDraft] = useState<EmailTemplateDoc | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testEmailInput, setTestEmailInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  // Live preview state
  const [previewHtml, setPreviewHtml] = useState('');
  const [unknownPlaceholders, setUnknownPlaceholders] = useState<string[]>([]);
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light');
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Logs tab state
  const [logs, setLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logStatusFilter, setLogStatusFilter] = useState('');

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const url = eventId
        ? `/api/admin/emails/templates?event=${eventId}`
        : '/api/admin/emails/templates';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
        setSmtpConfigured(Boolean(data.smtpConfigured));
        setSentToday(data.sentToday || 0);
        setDailyLimit(data.dailyLimit || 450);
        const initial =
          (data.templates || []).find((t: EmailTemplateDoc) => t.key === selectedKeyRef.current) ||
          data.templates?.[0] ||
          null;
        if (initial) {
          setDraft(initial);
          setDirty(false);
        }
      }
    } catch {
      toast.error('Failed to load email templates');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams();
      if (eventId) params.set('event', eventId);
      if (logStatusFilter) params.set('status', logStatusFilter);
      const res = await fetch(`/api/admin/emails/logs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setSentToday(data.sentToday || 0);
        setDailyLimit(data.dailyLimit || 450);
      }
    } catch {
      toast.error('Failed to load email logs');
    } finally {
      setLogsLoading(false);
    }
  }, [eventId, logStatusFilter]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs();
    }
  }, [activeTab, loadLogs]);

  // Warn about unsaved changes when leaving page
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Debounced live preview render
  useEffect(() => {
    if (!draft) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/admin/emails/templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'preview',
            eventId: eventId || undefined,
            template: {
              key: draft.key,
              subject: draft.subject,
              heading: draft.heading,
              bodyMarkdown: draft.bodyMarkdown,
              footerText: draft.footerText || '',
              bannerImageUrl: draft.bannerImageUrl || null,
              rulesNoteMarkdown: draft.rulesNoteMarkdown || '',
              sections: draft.sections,
            },
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setPreviewHtml(data.html || '');
          setUnknownPlaceholders(data.unknownPlaceholders || []);
        }
      } catch {}
    }, 280);
    return () => clearTimeout(timer);
  }, [draft, eventId]);

  const handleSelectTemplate = (key: string) => {
    if (dirty && !confirm('You have unsaved changes. Discard and switch template?')) {
      return;
    }
    setSelectedKey(key);
    const found = templates.find((t) => t.key === key);
    if (found) {
      setDraft(found);
      setDirty(false);
    }
  };

  const updateDraft = (patch: Partial<EmailTemplateDoc>) => {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
    setDirty(true);
  };

  const insertPlaceholderAtCursor = (key: string) => {
    const token = `{{${key}}}`;
    const el = bodyRef.current;
    if (!draft) return;
    if (!el) {
      updateDraft({ bodyMarkdown: `${draft.bodyMarkdown} ${token}` });
      return;
    }
    const start = el.selectionStart ?? draft.bodyMarkdown.length;
    const end = el.selectionEnd ?? start;
    const next =
      draft.bodyMarkdown.slice(0, start) + token + draft.bodyMarkdown.slice(end);
    updateDraft({ bodyMarkdown: next });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const applyMarkdownSnippet = (prefix: string, suffix = '') => {
    const el = bodyRef.current;
    if (!draft || !el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const selected = draft.bodyMarkdown.slice(start, end) || 'text';
    const next =
      draft.bodyMarkdown.slice(0, start) +
      prefix +
      selected +
      suffix +
      draft.bodyMarkdown.slice(end);
    updateDraft({ bodyMarkdown: next });
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/emails/templates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          key: draft.key,
          subject: draft.subject,
          heading: draft.heading,
          bodyMarkdown: draft.bodyMarkdown,
          footerText: draft.footerText || '',
          bannerImageUrl: draft.bannerImageUrl || null,
          rulesNoteMarkdown: draft.rulesNoteMarkdown || '',
          sections: draft.sections,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to save template');
        return;
      }
      setDraft(data.template);
      setTemplates((prev) =>
        prev.map((t) => (t.key === data.template.key ? data.template : t))
      );
      setDirty(false);
      toast.success('Template saved (new version recorded)');
    } catch {
      toast.error('Network error saving template');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSend = async () => {
    if (!draft) return;
    setSendingTest(true);
    try {
      const res = await fetch('/api/admin/emails/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_send',
          eventId: eventId || undefined,
          key: draft.key,
          testEmail: testEmailInput.trim() || undefined,
          templateOverride: {
            key: draft.key,
            subject: draft.subject,
            heading: draft.heading,
            bodyMarkdown: draft.bodyMarkdown,
            footerText: draft.footerText || '',
            bannerImageUrl: draft.bannerImageUrl || null,
            rulesNoteMarkdown: draft.rulesNoteMarkdown || '',
            sections: draft.sections,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to send test email');
        return;
      }
      toast.success(data.message || 'Test email sent');
      loadLogs();
    } catch {
      toast.error('Network error sending test email');
    } finally {
      setSendingTest(false);
    }
  };

  const handleResetDefault = async () => {
    if (!draft || !confirm('Reset this template back to its default text?')) return;
    try {
      const res = await fetch('/api/admin/emails/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset',
          eventId: eventId || undefined,
          key: draft.key,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDraft(data.template);
        setTemplates((prev) =>
          prev.map((t) => (t.key === data.template.key ? data.template : t))
        );
        setDirty(false);
        toast.success('Template reset to default');
      } else {
        toast.error(data.error || 'Reset failed');
      }
    } catch {
      toast.error('Network error resetting template');
    }
  };

  const handleRestoreHistory = async (index: number) => {
    if (!draft) return;
    try {
      const res = await fetch('/api/admin/emails/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'restore',
          eventId: eventId || undefined,
          key: draft.key,
          historyIndex: index,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDraft(data.template);
        setTemplates((prev) =>
          prev.map((t) => (t.key === data.template.key ? data.template : t))
        );
        setDirty(false);
        setHistoryOpen(false);
        toast.success('Previous version restored');
      }
    } catch {
      toast.error('Failed to restore version');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-neutral-400 font-mono text-sm">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-primary" />
        Loading Email Studio...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-mono text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Mail className="w-5 h-5 text-primary" />
            Email Studio &amp; Dispatch Logs
          </h1>
          <p className="text-neutral-400 mt-0.5">
            Customize participant QR ticket templates, preview mobile/dark layouts, and audit Gmail SMTP delivery.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg border border-white/10 bg-[#12121c] text-neutral-300">
            Today: <strong className="text-primary">{sentToday}</strong> / {dailyLimit} sent
          </div>
          <div className="flex rounded-lg border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-3.5 py-2 font-bold ${
                activeTab === 'editor' ? 'bg-primary text-black' : 'bg-[#12121c] text-neutral-300'
              }`}
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('senders')}
              className={`px-3.5 py-2 font-bold ${
                activeTab === 'senders' ? 'bg-primary text-black' : 'bg-[#12121c] text-neutral-300'
              }`}
            >
              Senders &amp; Failover
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-3.5 py-2 font-bold ${
                activeTab === 'logs' ? 'bg-primary text-black' : 'bg-[#12121c] text-neutral-300'
              }`}
            >
              Email Logs
            </button>
          </div>
        </div>
      </div>

      {/* SMTP Not Configured Banner */}
      {!smtpConfigured && (
        <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-red-300">SMTP not configured</div>
            <p className="text-[11px] text-red-200/80 mt-0.5">
              Set <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, and <code>SMTP_PASS</code> in your environment variables to send emails.
            </p>
          </div>
        </div>
      )}

      {/* Quick Event Day Reminder Dispatch */}
      <div className="p-4 rounded-xl border border-white/10 bg-[#12121c] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-bold text-white text-sm">
            Event Day Reminders (24h / 1h Kickoff)
          </div>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Uses your saved <code>reminder</code> template to notify all registered teams not yet checked in.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sendingReminder || !smtpConfigured}
            onClick={() => handleDispatchReminder('24h')}
            className="px-3.5 py-2 rounded-lg border border-white/15 bg-black/40 text-neutral-200 hover:border-primary hover:text-primary font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingReminder ? 'Dispatching...' : 'Send 24h Reminder'}
          </button>
          <button
            type="button"
            disabled={sendingReminder || !smtpConfigured}
            onClick={() => handleDispatchReminder('1h')}
            className="px-3.5 py-2 rounded-lg bg-primary text-black hover:opacity-90 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingReminder ? 'Dispatching...' : 'Send 1h Reminder'}
          </button>
        </div>
      </div>

      {activeTab === 'editor' && draft && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Editor Controls */}
          <div className="xl:col-span-6 space-y-5 p-5 rounded-xl border border-white/10 bg-[#12121c]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-neutral-400 uppercase text-[10px] mb-1">
                  Select Template
                </label>
                <SelectDropdown
                  ariaLabel="Select email template"
                  variant="admin"
                  value={draft.key}
                  onChange={handleSelectTemplate}
                  options={templates.map((t) => ({
                    value: t.key,
                    label: `${TEMPLATE_LABELS[t.key] || t.name} (v${t.version})`,
                  }))}
                />
              </div>

              <div className="flex items-center gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="px-3 py-2 rounded-lg border border-white/15 text-neutral-300 hover:text-white flex items-center gap-1.5"
                >
                  <History className="w-3.5 h-3.5" /> History ({draft.history?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="px-3 py-2 rounded-lg border border-white/15 text-neutral-300 hover:text-white flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </div>

            {unknownPlaceholders.length > 0 && (
              <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 text-[11px]">
                Unknown placeholders (will render blank):{' '}
                {unknownPlaceholders.map((p) => `{{${p}}}`).join(', ')}
              </div>
            )}

            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1">Subject</label>
              <input
                type="text"
                value={draft.subject}
                onChange={(e) => updateDraft({ subject: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
              />
            </div>

            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1">Heading</label>
              <input
                type="text"
                value={draft.heading}
                onChange={(e) => updateDraft({ heading: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
              />
            </div>

            {/* Placeholder Chips */}
            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1.5">
                Insert Placeholder at Cursor
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => insertPlaceholderAtCursor(ph)}
                    className="px-2 py-1 rounded bg-white/5 hover:bg-primary/20 border border-white/10 text-neutral-200 hover:text-primary text-[10px]"
                  >
                    {`{{${ph}}}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Markdown Body + Simple Toolbar */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-neutral-400 uppercase text-[10px]">
                  Body (Safe Markdown)
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => applyMarkdownSnippet('**', '**')}
                    className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white font-bold"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownSnippet('*', '*')}
                    className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white italic"
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownSnippet('## ')}
                    className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownSnippet('- ')}
                    className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white"
                  >
                    List
                  </button>
                </div>
              </div>
              <textarea
                ref={bodyRef}
                rows={7}
                value={draft.bodyMarkdown}
                onChange={(e) => updateDraft({ bodyMarkdown: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1">
                Rules / Important Notes (Markdown)
              </label>
              <textarea
                rows={3}
                value={draft.rulesNoteMarkdown}
                onChange={(e) => updateDraft({ rulesNoteMarkdown: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
              />
            </div>

            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1">
                Footer Text
              </label>
              <input
                type="text"
                value={draft.footerText}
                onChange={(e) => updateDraft({ footerText: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
              />
            </div>

            <div>
              <label className="block text-neutral-400 uppercase text-[10px] mb-1">
                Banner Image (Optional)
              </label>
              <ImageUpload
                value={draft.bannerImageUrl || ''}
                onChange={(url) => updateDraft({ bannerImageUrl: url || null })}
                eventSlug="email-banners"
              />
            </div>

            {/* Section Toggles */}
            <div className="pt-2 border-t border-white/10">
              <label className="block text-neutral-400 uppercase text-[10px] mb-2">
                Included Email Sections
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(draft.sections) as (keyof TemplateSections)[]).map((sec) => {
                  const locked = draft.key === 'confirmation' && sec === 'qr';
                  return (
                    <label
                      key={sec}
                      className="flex items-center gap-2 p-2 rounded-lg bg-black/30 border border-white/10 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={locked}
                        checked={locked ? true : draft.sections[sec]}
                        onChange={(e) =>
                          updateDraft({
                            sections: { ...draft.sections, [sec]: e.target.checked },
                          })
                        }
                      />
                      <span className="capitalize">
                        {sec}
                        {locked ? ' (Required)' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Save & Test Send */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-lg bg-primary text-black font-bold flex items-center gap-2 disabled:opacity-50"
                >
                  {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {dirty ? 'Save Changes *' : 'Save Template'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <input
                  type="email"
                  value={testEmailInput}
                  onChange={(e) => setTestEmailInput(e.target.value)}
                  placeholder="Test recipient (defaults to ADMIN_NOTIFY_EMAIL)"
                  className="flex-1 px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white"
                />
                <button
                  type="button"
                  onClick={handleTestSend}
                  disabled={sendingTest}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sendingTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Send Test Email to Me
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Live Iframe Preview */}
          <div className="xl:col-span-6 p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <span className="font-bold text-white uppercase tracking-wider">
                Live Sample Preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewWidth('desktop')}
                  className={`p-1.5 rounded border ${
                    previewWidth === 'desktop'
                      ? 'border-primary text-primary bg-primary/10'
                      : 'border-white/10 text-neutral-400'
                  }`}
                  title="Desktop Width"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWidth('mobile')}
                  className={`p-1.5 rounded border ${
                    previewWidth === 'mobile'
                      ? 'border-primary text-primary bg-primary/10'
                      : 'border-white/10 text-neutral-400'
                  }`}
                  title="Mobile Width (375px)"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTheme(previewTheme === 'light' ? 'dark' : 'light')}
                  className="p-1.5 rounded border border-white/10 text-neutral-300 hover:text-white"
                  title="Toggle Preview Frame Background"
                >
                  {previewTheme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div
              className={`rounded-lg p-3 flex justify-center overflow-auto ${
                previewTheme === 'dark' ? 'bg-[#09090d]' : 'bg-neutral-200'
              }`}
            >
              <iframe
                title="Email Preview"
                srcDoc={previewHtml}
                className="bg-white border border-white/10 transition-all"
                style={{
                  width: previewWidth === 'mobile' ? '375px' : '100%',
                  height: '720px',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'senders' && <MailSendersPanel eventId={eventId || undefined} />}

      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-white/10 bg-[#12121c]">
            <div className="flex items-center gap-2">
              <SelectDropdown
                ariaLabel="Filter email logs by status"
                variant="admin"
                value={logStatusFilter}
                onChange={setLogStatusFilter}
                className="min-w-[150px]"
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'sent', label: 'Sent Only' },
                  { value: 'failed', label: 'Failed Only' },
                ]}
              />
              <button
                type="button"
                onClick={loadLogs}
                className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white"
              >
                Refresh
              </button>
            </div>
            <a
              href={`/api/admin/emails/logs?format=csv${eventId ? `&event=${eventId}` : ''}`}
              className="px-4 py-2 rounded-lg bg-primary text-black font-bold flex items-center gap-2"
            >
              <Download className="w-4 h-4" /> Export CSV
            </a>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#12121c] overflow-x-auto">
            {logsLoading ? (
              <div className="p-10 text-center text-neutral-400">Loading email logs...</div>
            ) : logs.length === 0 ? (
              <div className="p-10 text-center text-neutral-500">No email logs recorded yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-neutral-400 bg-white/5">
                    <th className="p-3">Time</th>
                    <th className="p-3">Team</th>
                    <th className="p-3">Sender</th>
                    <th className="p-3">Recipients</th>
                    <th className="p-3">Template</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Error / Message ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {logs.map((l) => (
                    <tr key={l._id}>
                      <td className="p-3 text-neutral-400 whitespace-nowrap">
                        {new Date(l.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3 font-bold text-primary">{l.teamId || '-'}</td>
                      <td className="p-3 text-neutral-300 whitespace-nowrap">
                        {l.triggeredBy?.senderEmail || 'Primary'}
                      </td>
                      <td className="p-3 text-neutral-200">{(l.to || []).join(', ')}</td>
                      <td className="p-3 text-neutral-300">{l.templateKey}</td>
                      <td className="p-3">
                        {l.status === 'sent' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> Sent
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 text-red-400">
                            <XCircle className="w-3 h-3" /> Failed
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-neutral-400 max-w-xs truncate" title={l.error || l.messageId || ''}>
                        {l.error || l.messageId || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyOpen && draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#12121c] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-sm font-bold text-white">Version History (Last 5)</h2>
              <button type="button" onClick={() => setHistoryOpen(false)}>
                <X className="w-4 h-4 text-neutral-400" />
              </button>
            </div>
            {(draft.history || []).length === 0 ? (
              <p className="text-neutral-400 text-xs">No previous versions saved yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {draft.history.map((h, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg border border-white/10 bg-black/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-white font-bold truncate">{h.subject}</div>
                      <div className="text-[11px] text-neutral-400">
                        Saved by {h.savedBy} on {new Date(h.savedAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreHistory(i)}
                      className="px-3 py-1.5 rounded bg-primary text-black font-bold shrink-0"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
