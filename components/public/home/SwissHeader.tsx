'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Pause, Play } from 'lucide-react';

interface Announcement {
  _id: string;
  message: string;
}

interface TimerData {
  scheduledStart?: string | null;
  durationMs?: number;
  status?: string;
}

interface SectionsConfig {
  prizes?: boolean;
  tracks?: boolean;
  schedule?: boolean;
  rules?: boolean;
  faq?: boolean;
  coordinators?: boolean;
  organizers?: boolean;
  venue?: boolean;
}

interface SwissHeaderProps {
  eventName: string;
  logoUrl?: string;
  registrationOpen: boolean;
  timer?: TimerData;
  sections?: SectionsConfig;
  durationLabel?: string;
}

function formatCountdown(targetIso?: string | null, status?: string): string {
  if (status === 'running') return 'LIVE NOW · 24H SPRINT IN PROGRESS';
  if (status === 'paused') return 'TIMER PAUSED';
  if (status === 'ended') return 'HACKATHON CONCLUDED';
  if (!targetIso) return 'DATES TO BE ANNOUNCED';

  const target = new Date(targetIso);
  if (Number.isNaN(target.getTime())) return 'DATES TO BE ANNOUNCED';

  const diff = target.getTime() - Date.now();
  if (diff <= 0) {
    return `Starts ${target.toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  return `Starts in ${days}d ${hours}h ${mins}m`;
}

export default function SwissHeader({
  eventName,
  logoUrl,
  registrationOpen,
  timer,
  sections = {},
  durationLabel = '24 Hours',
}: SwissHeaderProps) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [countdownLabel, setCountdownLabel] = useState<string>(() =>
    timer?.scheduledStart
      ? new Date(timer.scheduledStart).toLocaleDateString('en-IN', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : `${durationLabel} Campus Sprint`
  );

  useEffect(() => {
    const update = () => setCountdownLabel(formatCountdown(timer?.scheduledStart, timer?.status));
    update();
    const id = setInterval(update, 30000);
    return () => clearInterval(id);
  }, [timer?.scheduledStart, timer?.status]);

  useEffect(() => {
    let active = true;
    const fetchAnnouncements = async () => {
      try {
        const res = await fetch('/api/public/announcements');
        if (res.ok && active) {
          const data = await res.json();
          setAnnouncements(data.announcements || []);
        }
      } catch {
        // Keep silent if offline
      }
    };
    fetchAnnouncements();
    const interval = setInterval(fetchAnnouncements, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const navItems = [
    sections.prizes !== false && { href: '#prizes', label: 'Prizes' },
    sections.tracks !== false && { href: '#tracks', label: 'Tracks' },
    sections.schedule !== false && { href: '#schedule', label: 'Schedule' },
    sections.rules !== false && { href: '#rules', label: 'Rules' },
    (sections.coordinators !== false || sections.organizers !== false) && {
      href: '#contact',
      label: 'Coordinators',
    },
    sections.venue !== false && { href: '#venue', label: 'Venue' },
    { href: '/certificate', label: 'Certificates' },
    sections.faq !== false && { href: '#faq', label: 'FAQ' },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <>
      {/* Status & Countdown Bar (Registration Open/Closed controlled by Super Admin) */}
      <div className="border-b border-rule bg-paper-2">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-2.5 text-ink font-medium">
            <span
              className={`inline-block w-2 h-2 ${registrationOpen ? 'bg-live' : 'bg-signal'}`}
              aria-hidden="true"
            />
            <span>{registrationOpen ? 'Registrations open' : 'Registrations closed'}</span>
          </div>
          <span className="font-mono text-sm text-muted">{countdownLabel}</span>
        </div>
      </div>

      {/* Live Admin Announcements Bar (shown only when announcements exist) */}
      {announcements.length > 0 && (
        <div className="border-b border-rule bg-paper">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 py-2 flex items-center gap-3 overflow-hidden">
            <span className="px-2 py-0.5 border border-signal text-signal font-mono text-xs font-bold shrink-0">
              UPDATE
            </span>
            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-label={isPaused ? 'Resume live announcements' : 'Pause live announcements'}
              className="px-2 py-0.5 border border-rule text-muted hover:text-ink hover:border-ink transition-colors inline-flex items-center gap-1 text-xs shrink-0 motion-reduce:hidden"
            >
              {isPaused ? (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Play</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <div className="overflow-hidden whitespace-nowrap flex-1 text-sm text-ink">
              <div
                className={isPaused ? '' : 'inline-block animate-pulse motion-reduce:animate-none'}
              >
                {announcements.map((a, idx) => (
                  <span key={a._id} className="mr-8">
                    {idx > 0 ? '| ' : ''}
                    {a.message}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Header */}
      <header className="border-b border-rule bg-paper sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-grotesk text-lg font-bold tracking-tight text-ink whitespace-nowrap"
            >
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={eventName}
                  width={32}
                  height={32}
                  unoptimized
                  className="w-7 h-7 object-contain"
                />
              ) : null}
              <span>{eventName}</span>
            </Link>
            <span className="hidden sm:inline-block text-sm px-2 py-0.5 border border-rule text-muted whitespace-nowrap">
              Chennai
            </span>
          </div>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-muted"
          >
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-ink transition-colors whitespace-nowrap py-2"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <Link
            href={registrationOpen ? '/register' : '/find-registration'}
            className="inline-flex items-center justify-center min-h-[44px] px-5 bg-signal text-signal-ink text-sm font-medium hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            {registrationOpen ? 'Register' : 'Find Ticket'}
          </Link>
        </div>

        {/* Mobile anchor nav (360px friendly, >= 44px tap height) */}
        <nav
          aria-label="Mobile sections"
          className="md:hidden border-t border-rule bg-paper-2/60 px-4 flex items-center gap-4 overflow-x-auto text-sm font-medium text-muted"
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap py-2.5 min-h-[44px] inline-flex items-center hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>
    </>
  );
}
