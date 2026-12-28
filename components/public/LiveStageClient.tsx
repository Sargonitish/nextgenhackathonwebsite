'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import FlipCountdown from '@/components/public/FlipCountdown';
import { formatIstDateTime } from '@/lib/eventStatus';
import type { TimerState } from '@/lib/timer';
import { ArrowLeft, Megaphone, Maximize, Minimize, Zap } from 'lucide-react';

export interface LiveAnnouncementItem {
  _id: string;
  message: string;
  createdAt: string;
}

interface LiveStageClientProps {
  eventName: string;
  initialTimer: TimerState | null;
  initialServerNow: number;
  initialAnnouncements: LiveAnnouncementItem[];
}

export default function LiveStageClient({
  eventName,
  initialTimer,
  initialServerNow,
  initialAnnouncements,
}: LiveStageClientProps) {
  const [announcements, setAnnouncements] =
    useState<LiveAnnouncementItem[]>(initialAnnouncements);
  const [fullscreen, setFullscreen] = useState(false);

  const fetchAnnouncements = async () => {
    try {
      const res = await fetch('/api/public/announcements');
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const interval = setInterval(fetchAnnouncements, 20000);
    return () => clearInterval(interval);
  }, []);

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

  const formattedStart = initialTimer?.scheduledStart
    ? formatIstDateTime(initialTimer.scheduledStart)
    : null;

  return (
    <div className="min-h-screen bg-[#07070c] text-white flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden select-none">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(234,88,12,0.08)_0%,transparent_60%)] -z-10" />

      {/* Top Header Bar */}
      <header className="flex items-center justify-between gap-4 z-20">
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
      <main className="my-auto py-12 flex flex-col items-center justify-center z-10 scale-95 sm:scale-105 md:scale-125 transition-transform">
        <FlipCountdown
          initialTimer={initialTimer}
          initialServerNow={initialServerNow}
          size="xl"
          showProgress={true}
        />
      </main>

      {/* Bottom Live Announcement Marquee */}
      <footer className="z-20 w-full max-w-6xl mx-auto">
        {announcements.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-black/60 backdrop-blur-xl p-3 flex items-center gap-3 overflow-hidden shadow-2xl">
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
        )}
      </footer>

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
