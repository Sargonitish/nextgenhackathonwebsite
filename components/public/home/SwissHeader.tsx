'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Award,
  ExternalLink,
  Pause,
  Play,
  ScanLine,
  Ticket,
  X,
} from 'lucide-react';
import { deriveEventStatus } from '@/lib/eventStatus';
import type { TimerState } from '@/lib/timer';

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
  timer?: Partial<TimerState> | null;
  sections?: SectionsConfig;
  durationLabel?: string;
  initialServerNow?: number;
}

const REPO_URL = 'https://github.com/Sargonitish/nextgenhackathonwebsite';
const SHOW_OPEN_SOURCE_INFO = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';

function OpenSourceEmblem({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.75a9.25 9.25 0 1 0 3.57 17.78l-2.08-4.98a3.85 3.85 0 1 1-2.98 0l-2.08 4.98A9.25 9.25 0 0 0 12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SwissHeader({
  eventName,
  logoUrl,
  registrationOpen,
  timer,
  sections = {},
  durationLabel = '24 Hours',
  initialServerNow,
}: SwissHeaderProps) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [osModalOpen, setOsModalOpen] = useState(false);
  const [eventStatus, setEventStatus] = useState(() =>
    deriveEventStatus(timer, registrationOpen, initialServerNow || Date.now(), durationLabel)
  );

  useEffect(() => {
    if (!osModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [osModalOpen]);

  useEffect(() => {
    const update = () =>
      setEventStatus(deriveEventStatus(timer, registrationOpen, Date.now(), durationLabel));
    update();
    const id = setInterval(update, 30000);
    return () => clearInterval(id);
  }, [timer, registrationOpen, durationLabel]);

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
    sections.faq !== false && { href: '#faq', label: 'FAQ' },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <>
      {/* Unified Status & Countdown Bar */}
      <div className="border-b border-rule bg-paper-2">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-2.5 text-ink font-medium">
            <span
              className={`inline-block w-2 h-2 ${eventStatus.canRegister || eventStatus.phase === 'live' ? 'bg-live' : 'bg-signal'}`}
              aria-hidden="true"
            />
            <span>{eventStatus.registrationLabel}</span>
          </div>
          <span className="font-mono text-sm text-muted">{eventStatus.countdownSummary}</span>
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

          <div className="flex items-center gap-2 shrink-0">
            {SHOW_OPEN_SOURCE_INFO && (
              <button
                type="button"
                onClick={() => setOsModalOpen(true)}
                title="Open-source platform info"
                aria-label="About HackX open-source platform"
                aria-haspopup="dialog"
                aria-expanded={osModalOpen}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] border border-rule bg-paper-2 text-ink hover:border-signal hover:text-signal transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal cursor-pointer"
              >
                <OpenSourceEmblem className="w-5 h-5" />
              </button>
            )}

            <Link
              href={eventStatus.canRegister ? '/register' : '/find-registration'}
              className="inline-flex items-center justify-center min-h-[44px] px-5 bg-signal text-signal-ink text-sm font-medium hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              {eventStatus.canRegister ? 'Register' : 'Find Ticket'}
            </Link>
          </div>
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

      {/* Open-Source Platform Info Modal */}
      {SHOW_OPEN_SOURCE_INFO && osModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="opensource-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setOsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg border border-rule bg-[#12141C] text-ink p-6 sm:p-7 space-y-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-rule pb-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 shrink-0 border border-signal/40 bg-signal/10 text-signal flex items-center justify-center">
                  <OpenSourceEmblem className="w-5 h-5" />
                </span>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
                    Open-Source Platform
                  </p>
                  <h2
                    id="opensource-dialog-title"
                    className="font-grotesk text-xl sm:text-2xl font-bold text-ink mt-0.5"
                  >
                    HackX Hackathon Engine
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOsModalOpen(false)}
                aria-label="Close open-source dialog"
                className="min-w-[40px] min-h-[40px] border border-rule bg-paper text-muted hover:text-ink hover:border-ink inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              This website is a live demo of HackX, a free, zero-cost-tier open-source platform for college hackathons built with Next.js 14, Neon Postgres, Drizzle ORM, Better Auth, and Cloudinary.
            </p>

            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <Ticket className="w-4 h-4 text-signal shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-ink/90">
                  Multi-step Free or Paid UPI team registration with instant QR Builder Passes.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <ScanLine className="w-4 h-4 text-signal shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-ink/90">
                  Organizer RBAC portal, payment verification gate, and camera QR desk check-in.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Award className="w-4 h-4 text-signal shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-ink/90">
                  Browser-rendered PNG/PDF Certificate Studio with 128-bit QR verification.
                </span>
              </li>
            </ul>

            <div className="pt-2 border-t border-rule space-y-2.5">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
              >
                <span>Deploy Your Own on GitHub</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/demo"
                  onClick={() => setOsModalOpen(false)}
                  className="min-h-[44px] px-4 border border-rule bg-paper text-ink hover:border-signal font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center transition-colors"
                >
                  Organizer Demo
                </Link>
                <Link
                  href="/certificate?demo=1"
                  onClick={() => setOsModalOpen(false)}
                  className="min-h-[44px] px-4 border border-rule bg-paper text-ink hover:border-signal font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center transition-colors"
                >
                  Sample Certificate
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
