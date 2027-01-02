'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Megaphone, Send, Trash2, RefreshCw, Clock, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { parseIstDatetimeLocal, toIstDatetimeLocalValue } from '@/lib/istTime';

interface AnnouncementItem {
  _id: string;
  id?: string;
  message: string;
  publishAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

type AnnouncementStatus = 'Scheduled' | 'Live' | 'Expired';

function getAnnouncementStatus(item: AnnouncementItem): AnnouncementStatus {
  const now = Date.now();
  const expiresMs = item.expiresAt ? new Date(item.expiresAt).getTime() : null;
  if (expiresMs !== null && !Number.isNaN(expiresMs) && expiresMs <= now) {
    return 'Expired';
  }
  const publishMs = item.publishAt ? new Date(item.publishAt).getTime() : null;
  if (publishMs !== null && !Number.isNaN(publishMs) && publishMs > now) {
    return 'Scheduled';
  }
  return 'Live';
}

function formatIstStamp(iso: string | null | undefined): string {
  const local = toIstDatetimeLocalValue(iso);
  if (!local) return '';
  return `${local.replace('T', ' ')} IST`;
}

export default function AnnouncementsAdminPage() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get('event') || '';

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [message, setMessage] = useState('');
  const [publishAtLocal, setPublishAtLocal] = useState('');
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchAnnouncements = useCallback(async () => {
    try {
      const url = eventId ? `/api/admin/announcements?event=${eventId}` : '/api/admin/announcements';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    let publishAtIso: string | null = null;
    let expiresAtIso: string | null = null;

    if (publishAtLocal.trim()) {
      publishAtIso = parseIstDatetimeLocal(publishAtLocal);
      if (!publishAtIso) {
        toast.error('Invalid Schedule Publish At (IST) value');
        return;
      }
    }

    if (expiresAtLocal.trim()) {
      expiresAtIso = parseIstDatetimeLocal(expiresAtLocal);
      if (!expiresAtIso) {
        toast.error('Invalid Auto-Expire At (IST) value');
        return;
      }
    }

    if (
      publishAtIso &&
      expiresAtIso &&
      new Date(expiresAtIso).getTime() <= new Date(publishAtIso).getTime()
    ) {
      toast.error('Auto-Expire time must be after Schedule Publish time');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || undefined,
          message,
          publishAt: publishAtIso,
          expiresAt: expiresAtIso,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to post announcement');
        return;
      }

      const isScheduledForFuture =
        publishAtIso && new Date(publishAtIso).getTime() > Date.now();
      toast.success(
        isScheduledForFuture
          ? 'Announcement scheduled! It will go live automatically at the chosen IST time.'
          : 'Announcement broadcasted! Appears on public ticker within 20s.'
      );
      setMessage('');
      setPublishAtLocal('');
      setExpiresAtLocal('');
      fetchAnnouncements();
    } catch {
      toast.error('Network error posting announcement');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this announcement from ticker?')) return;
    try {
      const res = await fetch(`/api/admin/announcements?id=${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success('Announcement deleted');
        fetchAnnouncements();
      } else {
        toast.error('Failed to delete announcement');
      }
    } catch {
      toast.error('Network error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto font-mono text-xs">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-primary" />
            Live Marquee Announcements
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Broadcast urgent updates or schedule timed announcements for the public home marquee and live hall projector ticker.
          </p>
        </div>
      </div>

      {/* Post Form */}
      <form onSubmit={handlePost} className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-4">
        <label className="block text-neutral-300 font-semibold">
          Broadcast Message
        </label>
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="e.g. Midnight Pizza has arrived at the Cafeteria Lounge. Bring your hacker badges."
          required
          className="w-full px-3.5 py-2.5 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary text-xs"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label
              htmlFor="announcement-publish-at"
              className="flex items-center gap-1.5 text-neutral-300 font-semibold mb-1.5"
            >
              <CalendarClock className="w-3.5 h-3.5 text-primary" />
              Schedule Publish At (IST)
              <span className="text-[10px] font-normal text-neutral-500">(Optional)</span>
            </label>
            <input
              id="announcement-publish-at"
              type="datetime-local"
              value={publishAtLocal}
              onChange={(e) => setPublishAtLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary text-xs"
            />
            <p className="text-[10px] text-neutral-500 mt-1">
              Leave blank to publish immediately.
            </p>
          </div>

          <div>
            <label
              htmlFor="announcement-expires-at"
              className="flex items-center gap-1.5 text-neutral-300 font-semibold mb-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-primary" />
              Auto-Expire At (IST)
              <span className="text-[10px] font-normal text-neutral-500">(Optional)</span>
            </label>
            <input
              id="announcement-expires-at"
              type="datetime-local"
              value={expiresAtLocal}
              onChange={(e) => setExpiresAtLocal(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-white focus:outline-none focus:border-primary text-xs"
            />
            <p className="text-[10px] text-neutral-500 mt-1">
              Leave blank to remain active until deleted.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-neutral-500">
              Automatically distributed to connected devices within 20 seconds.
            </span>
            {(publishAtLocal || expiresAtLocal) && (
              <button
                type="button"
                onClick={() => {
                  setPublishAtLocal('');
                  setExpiresAtLocal('');
                }}
                className="text-[11px] text-neutral-400 hover:text-white underline"
              >
                Clear schedule
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting || !message.trim()}
            className="px-4 py-2 rounded-lg bg-primary hover:opacity-90 text-black font-bold flex items-center gap-2 shadow-lg shadow-primary/20 transition-all disabled:opacity-40"
          >
            {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {publishAtLocal ? 'Schedule Ticker Message' : 'Broadcast Ticker Message'}
          </button>
        </div>
      </form>

      {/* Announcements List */}
      <div className="p-5 rounded-xl border border-white/10 bg-[#12121c] space-y-3">
        <h2 className="text-sm font-bold text-white mb-2">Live, Scheduled &amp; Recent Broadcasts</h2>

        {loading ? (
          <div className="py-8 text-center text-neutral-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-primary" />
            Loading announcements...
          </div>
        ) : announcements.length === 0 ? (
          <div className="py-8 text-center text-neutral-500 border border-dashed border-white/10 rounded-lg">
            No announcements currently active. Type a message above to broadcast.
          </div>
        ) : (
          <div className="space-y-2">
            {announcements.map((a) => {
              const status = getAnnouncementStatus(a);
              const badgeClass =
                status === 'Live'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : status === 'Scheduled'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-red-500/15 text-red-300 border-red-500/30';

              return (
                <div
                  key={a._id}
                  className="flex items-start justify-between gap-4 p-3 rounded-lg border border-white/10 bg-black/40 hover:border-white/20 transition-all"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeClass}`}
                      >
                        {status}
                      </span>
                      <span className="text-[10px] text-neutral-500">
                        Posted{' '}
                        {new Date(a.createdAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'Asia/Kolkata',
                        })}{' '}
                        IST
                      </span>
                    </div>
                    <p className="text-white text-xs font-medium break-words">{a.message}</p>
                    {(a.publishAt || a.expiresAt) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-neutral-400 pt-0.5">
                        {a.publishAt && (
                          <span>Publish: {formatIstStamp(a.publishAt)}</span>
                        )}
                        {a.expiresAt && (
                          <span>Expires: {formatIstStamp(a.expiresAt)}</span>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(a._id)}
                    title="Remove Announcement"
                    className="p-1.5 rounded border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
