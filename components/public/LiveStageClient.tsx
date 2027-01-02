'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import FlipCountdown from '@/components/public/FlipCountdown';
import { formatIstDateTime } from '@/lib/eventStatus';
import { computeTimerView, type TimerState } from '@/lib/timer';
import { buildVisualQrSvg } from '@/lib/visualQr';
import type { ScheduleItemData } from '@/db/schema';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  FolderCheck,
  LifeBuoy,
  Maximize,
  Megaphone,
  Minimize,
  QrCode,
  Radio,
  Users,
  Zap,
} from 'lucide-react';

export interface LiveAnnouncementItem {
  _id: string;
  message: string;
  createdAt: string;
}

export interface LivePulseData {
  checkedInTeams: number;
  totalTeams: number;
  finalSubmissions: number;
  openHelpTickets: number;
  publishGallery: boolean;
  schedule: ScheduleItemData[];
}

interface LiveStageClientProps {
  eventName: string;
  initialTimer: TimerState | null;
  initialServerNow: number;
  initialAnnouncements: LiveAnnouncementItem[];
  initialPulse: LivePulseData;
  initialSiteOrigin: string;
}

interface ScheduleSpotlight {
  nowItem: ScheduleItemData | null;
  nextItem: ScheduleItemData | null;
  stateLabel: string;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function parseTimeToMinutes(rawTime: string): number | null {
  if (!rawTime) return null;
  const match = rawTime.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3]?.toUpperCase();
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else if (hours < 0 || hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
}

function getIstMidnightUtcMs(anchorMs: number): number {
  const istShifted = anchorMs + IST_OFFSET_MS;
  const istDayStart = Math.floor(istShifted / 86_400_000) * 86_400_000;
  return istDayStart - IST_OFFSET_MS;
}

function resolveScheduleSpotlight(
  schedule: ScheduleItemData[],
  timer: TimerState | null,
  nowMs: number
): ScheduleSpotlight {
  const sorted = [...schedule].sort((a, b) => a.order - b.order);
  if (sorted.length === 0) {
    return {
      nowItem: null,
      nextItem: null,
      stateLabel: 'Schedule Standby',
    };
  }

  const anchorIso = timer?.startedAt || timer?.scheduledStart || null;
  const anchorMs = anchorIso ? new Date(anchorIso).getTime() : Number.NaN;

  if (!Number.isNaN(anchorMs)) {
    const dayOrderMap = new Map<string, number>();
    let nextDayIdx = 0;

    const timedItems = sorted.map((item) => {
      const dayKey = (item.day || 'Day 1').trim().toLowerCase();
      let dayIndex = dayOrderMap.get(dayKey);
      if (dayIndex === undefined) {
        const dayNumMatch = dayKey.match(/day\s*(\d+)/i);
        dayIndex = dayNumMatch ? Math.max(0, parseInt(dayNumMatch[1], 10) - 1) : nextDayIdx;
        dayOrderMap.set(dayKey, dayIndex);
        nextDayIdx = Math.max(nextDayIdx + 1, dayIndex + 1);
      }
      const mins = parseTimeToMinutes(item.time);
      const startMs =
        mins !== null
          ? getIstMidnightUtcMs(anchorMs) + dayIndex * 86_400_000 + mins * 60_000
          : null;
      return { item, startMs };
    });

    const validTimed = timedItems.filter((entry) => entry.startMs !== null);
    if (validTimed.length > 0) {
      let currentIdx = -1;
      for (let i = 0; i < validTimed.length; i++) {
        if ((validTimed[i].startMs as number) <= nowMs) {
          currentIdx = i;
        }
      }

      if (currentIdx === -1) {
        return {
          nowItem: null,
          nextItem: validTimed[0].item,
          stateLabel: 'Opening Soon',
        };
      }

      const nowItem = validTimed[currentIdx].item;
      const nextItem = validTimed[currentIdx + 1]?.item ?? null;
      return {
        nowItem,
        nextItem,
        stateLabel: nextItem ? 'In Progress' : 'Final Milestone',
      };
    }
  }

  // Fallback when timestamps are unavailable: map via timer progress or first two items
  const view = computeTimerView(timer, nowMs);
  if (view.status === 'ended') {
    return {
      nowItem: sorted[sorted.length - 1],
      nextItem: null,
      stateLabel: 'Event Concluded',
    };
  }
  if (view.status === 'not_started') {
    return {
      nowItem: null,
      nextItem: sorted[0],
      stateLabel: 'Opening Soon',
    };
  }

  const idx = Math.min(
    sorted.length - 1,
    Math.floor((view.progressPercent / 100) * sorted.length)
  );
  return {
    nowItem: sorted[idx],
    nextItem: sorted[idx + 1] ?? null,
    stateLabel: 'Live Schedule',
  };
}

export default function LiveStageClient({
  eventName,
  initialTimer,
  initialServerNow,
  initialAnnouncements,
  initialPulse,
  initialSiteOrigin,
}: LiveStageClientProps) {
  const [announcements, setAnnouncements] =
    useState<LiveAnnouncementItem[]>(initialAnnouncements);
  const [pulse, setPulse] = useState<LivePulseData>(initialPulse);
  const [liveTimer, setLiveTimer] = useState<TimerState | null>(initialTimer);
  const [fullscreen, setFullscreen] = useState(false);
  const [siteOrigin, setSiteOrigin] = useState(initialSiteOrigin);
  const [nowMs, setNowMs] = useState(initialServerNow);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setSiteOrigin(window.location.origin.replace(/\/+$/, ''));
    }
  }, []);

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await fetch('/api/public/announcements');
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
      }
    } catch (err) {
      console.error('Failed to refresh announcements:', err);
    }
  }, []);

  const fetchPulse = useCallback(async () => {
    try {
      const res = await fetch('/api/public/live-pulse');
      if (res.ok) {
        const data = await res.json();
        setPulse({
          checkedInTeams: Number(data.checkedInTeams ?? 0),
          totalTeams: Number(data.totalTeams ?? 0),
          finalSubmissions: Number(data.finalSubmissions ?? 0),
          openHelpTickets: Number(data.openHelpTickets ?? 0),
          publishGallery: Boolean(data.publishGallery),
          schedule: Array.isArray(data.schedule) ? data.schedule : [],
        });
        if (data.timer !== undefined) {
          setLiveTimer(data.timer ? (data.timer as TimerState) : null);
        }
        setNowMs(Date.now());
      }
    } catch (err) {
      console.error('Failed to refresh live pulse:', err);
    }
  }, []);

  useEffect(() => {
    const annInterval = setInterval(fetchAnnouncements, 20000);
    const pulseInterval = setInterval(fetchPulse, 30000);
    return () => {
      clearInterval(annInterval);
      clearInterval(pulseInterval);
    };
  }, [fetchAnnouncements, fetchPulse]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    handleFullscreenChange();
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const formattedStart = liveTimer?.scheduledStart
    ? formatIstDateTime(liveTimer.scheduledStart)
    : null;

  const spotlight = useMemo(
    () => resolveScheduleSpotlight(pulse.schedule, liveTimer, nowMs),
    [pulse.schedule, liveTimer, nowMs]
  );

  const checkinPercent =
    pulse.totalTeams > 0
      ? Math.min(100, Math.round((pulse.checkedInTeams / pulse.totalTeams) * 100))
      : 0;

  const qrPath = pulse.publishGallery ? '/projects' : '/me';
  const qrUrl = `${siteOrigin}${qrPath}`;
  const qrHeading = pulse.publishGallery ? 'Project Gallery' : 'Participant Hub';
  const qrSubtext = pulse.publishGallery
    ? 'Scan to explore live demos'
    : 'Scan for pass, team & mentor queue';

  const qrSvg = useMemo(
    () =>
      buildVisualQrSvg({
        data: qrUrl,
        size: 180,
        design: {
          enabled: true,
          preset: 'clean_minimal',
          dotStyle: 'rounded',
          eyeStyle: 'rounded',
          fgColor: '#0A0B0F',
          bgColor: '#F5F2E9',
          eyeColor: '#EA580C',
          useGradient: false,
          centerMode: 'monogram',
          monogramText: 'HX',
          frameStyle: 'none',
        },
      }),
    [qrUrl]
  );

  return (
    <div className="min-h-screen bg-[#07070c] text-white flex flex-col justify-between gap-6 p-5 sm:p-8 lg:p-10 relative overflow-hidden select-none">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_26%,rgba(234,88,12,0.10)_0%,transparent_58%)] -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_85%,rgba(0,255,157,0.05)_0%,transparent_45%)] -z-10" />

      {/* Top Header Bar */}
      <header className="flex items-center justify-between gap-4 z-20 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
            <Zap className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-mono font-extrabold text-lg sm:text-xl tracking-tight text-white uppercase">
              {eventName} / Live Stage Display
            </h1>
            <div className="font-mono text-xs text-neutral-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-primary inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary motion-safe:animate-pulse" />
                Auditorium Synchronized
              </span>
              {formattedStart && (
                <span className="text-neutral-400">Kickoff: {formattedStart}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="min-h-[40px] px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-300 text-xs font-mono inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="min-h-[40px] min-w-[40px] p-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-300 transition-colors flex items-center justify-center cursor-pointer"
          >
            {fullscreen ? (
              <Minimize className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Maximize className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Center Giant Flip Timer (Server-hydrated, zero flash) */}
      <main className="my-auto py-4 sm:py-6 flex flex-col items-center justify-center z-10 scale-95 sm:scale-100 xl:scale-110 transition-transform">
        <FlipCountdown
          initialTimer={initialTimer}
          initialServerNow={initialServerNow}
          size="xl"
          showProgress={true}
        />
      </main>

      {/* Bottom Projector HUD + Announcements */}
      <section className="z-20 w-full max-w-7xl mx-auto flex flex-col gap-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Now / Up Next Schedule Spotlight */}
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0d0e17]/85 backdrop-blur-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-neutral-300 font-bold">
                <CalendarClock className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Schedule Spotlight</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full border border-white/10 bg-white/5 font-mono text-[11px] uppercase tracking-wider text-neutral-300">
                {spotlight.stateLabel}
              </span>
            </div>

            {spotlight.nowItem || spotlight.nextItem ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-3.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-primary">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary motion-safe:animate-pulse" />
                        Now
                      </span>
                      {spotlight.nowItem && (
                        <span className="font-mono text-[11px] text-neutral-300">
                          {spotlight.nowItem.day ? `${spotlight.nowItem.day} / ` : ''}
                          {spotlight.nowItem.time}
                        </span>
                      )}
                    </div>
                    {spotlight.nowItem ? (
                      <>
                        <p className="font-semibold text-base text-white leading-snug line-clamp-2">
                          {spotlight.nowItem.title}
                        </p>
                        {spotlight.nowItem.description && (
                          <p className="text-xs text-neutral-300 mt-1 line-clamp-2">
                            {spotlight.nowItem.description}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-neutral-300 leading-snug">
                        Doors open. Preparing for kickoff milestone.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-neutral-400">
                        Up Next
                      </span>
                      {spotlight.nextItem && (
                        <span className="font-mono text-[11px] text-neutral-400">
                          {spotlight.nextItem.day ? `${spotlight.nextItem.day} / ` : ''}
                          {spotlight.nextItem.time}
                        </span>
                      )}
                    </div>
                    {spotlight.nextItem ? (
                      <>
                        <p className="font-semibold text-base text-neutral-100 leading-snug line-clamp-2">
                          {spotlight.nextItem.title}
                        </p>
                        {spotlight.nextItem.description && (
                          <p className="text-xs text-neutral-400 mt-1 line-clamp-2">
                            {spotlight.nextItem.description}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-neutral-400 leading-snug">
                        Final stage milestone active.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-neutral-300 font-mono">
                Event schedule will appear here automatically once published.
              </div>
            )}
          </div>

          {/* Live Event Pulse Counters */}
          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#0d0e17]/85 backdrop-blur-xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-neutral-300 font-bold">
                <Radio className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Live Event Pulse</span>
              </div>
              <span className="font-mono text-[11px] text-neutral-400 uppercase tracking-wider">
                30s Sync
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 flex-1">
              {/* Checked In Teams */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col justify-between">
                <div className="flex items-center gap-1.5 text-neutral-400">
                  <Users className="w-3.5 h-3.5 text-primary flex-shrink-0" aria-hidden="true" />
                  <span className="font-mono text-[10px] uppercase tracking-wider truncate">
                    Checked In
                  </span>
                </div>
                <div className="mt-2">
                  <div className="font-mono font-black text-2xl sm:text-3xl text-white leading-none">
                    {pulse.checkedInTeams}
                    <span className="text-sm font-bold text-neutral-400">
                      /{pulse.totalTeams}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-700"
                      style={{ width: `${checkinPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Final Submissions */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col justify-between">
                <div className="flex items-center gap-1.5 text-neutral-400">
                  <FolderCheck
                    className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] uppercase tracking-wider truncate">
                    Submissions
                  </span>
                </div>
                <div className="mt-2">
                  <div className="font-mono font-black text-2xl sm:text-3xl text-white leading-none">
                    {pulse.finalSubmissions}
                  </div>
                  <p className="font-mono text-[10px] text-emerald-400 uppercase tracking-wider mt-2 truncate">
                    {pulse.publishGallery ? 'Gallery Live' : 'Final Locked'}
                  </p>
                </div>
              </div>

              {/* Open Mentor Queue */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col justify-between">
                <div className="flex items-center gap-1.5 text-neutral-400">
                  <LifeBuoy
                    className={`w-3.5 h-3.5 flex-shrink-0 ${
                      pulse.openHelpTickets > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] uppercase tracking-wider truncate">
                    Mentor Queue
                  </span>
                </div>
                <div className="mt-2">
                  <div className="font-mono font-black text-2xl sm:text-3xl text-white leading-none">
                    {pulse.openHelpTickets}
                  </div>
                  <p
                    className={`font-mono text-[10px] uppercase tracking-wider mt-2 truncate ${
                      pulse.openHelpTickets > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {pulse.openHelpTickets > 0 ? 'Open Tickets' : 'Queue Clear'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Scannable Stage QR Card */}
          <div className="lg:col-span-3 rounded-2xl border border-white/15 bg-[#0d0e17]/90 backdrop-blur-xl p-4 flex items-center gap-4 shadow-2xl">
            <div
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-[#F5F2E9] p-1.5 flex-shrink-0 shadow-lg [&_svg]:w-full [&_svg]:h-full [&_svg]:block"
              aria-label={`QR code for ${qrHeading}`}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <div className="min-w-0 flex flex-col justify-center">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-primary">
                <QrCode className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                <span>Stage Scan</span>
              </div>
              <h2 className="font-mono font-extrabold text-base sm:text-lg text-white leading-tight mt-1">
                {qrHeading}
              </h2>
              <p className="text-xs text-neutral-300 mt-1 leading-snug">{qrSubtext}</p>
              <span className="mt-2 inline-block font-mono text-[11px] text-neutral-200 bg-white/10 border border-white/10 rounded-lg px-2 py-0.5 w-fit">
                {qrPath}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Live Announcement Marquee or Default Event Status Bar */}
        <footer>
          {announcements.length > 0 ? (
            <div className="rounded-2xl border border-white/10 bg-black/65 backdrop-blur-xl p-3 flex items-center gap-3 overflow-hidden shadow-2xl">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-[#0A0B0F] font-mono font-bold text-xs uppercase tracking-wider flex-shrink-0">
                <Megaphone className="w-4 h-4" aria-hidden="true" />
                <span>Announcements</span>
              </div>

              <div className="overflow-hidden whitespace-nowrap flex-1">
                <div className="inline-block animate-marquee font-mono text-sm text-neutral-200">
                  {announcements.map((a) => (
                    <span key={a._id} className="mx-8">
                      [UPDATE] {a.message}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-black/55 backdrop-blur-xl p-3 flex items-center justify-between gap-3 shadow-2xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-neutral-200 font-mono font-bold text-xs uppercase tracking-wider flex-shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Stage Feed</span>
                </div>
                <p className="font-mono text-xs sm:text-sm text-neutral-300 truncate">
                  {eventName} auditorium display active. Stage announcements and round alerts will
                  broadcast here live.
                </p>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-neutral-400 flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Standby
              </span>
            </div>
          )}
        </footer>
      </section>

      <style jsx global>{`
        @keyframes marquee {
          0% {
            transform: translateX(100%);
          }
          100% {
            transform: translateX(-100%);
          }
        }
        .animate-marquee {
          display: inline-block;
          white-space: nowrap;
          animation: marquee 30s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-marquee {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
