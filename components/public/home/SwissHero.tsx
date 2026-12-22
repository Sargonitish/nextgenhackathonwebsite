import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { formatFeeLabel, type PaymentSettings } from '@/lib/payment';
import { deriveEventStatus } from '@/lib/eventStatus';
import type { TimerState } from '@/lib/timer';
import HeroBadge3D from '@/components/public/home/HeroBadge3D';

interface SwissHeroProps {
  title: string;
  tagline?: string;
  venueName?: string;
  scheduledStart?: string | null;
  timer?: Partial<TimerState> | null;
  minTeamSize: number;
  maxTeamSize: number;
  prizePool?: string;
  registrationOpen: boolean;
  durationLabel?: string;
  payment?: PaymentSettings;
}

export default function SwissHero({
  title,
  tagline,
  venueName,
  scheduledStart,
  timer,
  minTeamSize,
  maxTeamSize,
  prizePool,
  registrationOpen,
  durationLabel = '24 Hours',
  payment,
}: SwissHeroProps) {
  const feeLabel = formatFeeLabel(payment);
  const isPaid = Boolean(payment?.isPaid && payment?.amount && payment.amount > 0);
  const eventStatus = deriveEventStatus(
    timer || { scheduledStart: scheduledStart ?? null },
    registrationOpen,
    Date.now(),
    durationLabel
  );
  const formattedDate = eventStatus.formattedStartIst;

  return (
    <section className="border-b border-rule">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 py-10 sm:py-14 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-8">
            <h1 className="font-grotesk text-[2.75rem] sm:text-7xl lg:text-[5.25rem] font-bold tracking-tight leading-[0.95] text-ink mb-6">
              Build Autonomous Agents.
            </h1>
            <p className="text-base sm:text-xl text-muted max-w-2xl leading-relaxed mb-8">
              {tagline ||
                `${title}: ${durationLabel} campus hackathon in Chennai. ${
                  isPaid ? `Entry fee: ${feeLabel}.` : 'Free student entry.'
                }`}
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href={eventStatus.canRegister ? '/register' : '/find-registration'}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 bg-signal text-signal-ink text-sm font-medium shadow-hard-ink motion-safe:hover:translate-x-[2px] motion-safe:hover:translate-y-[2px] transition-transform motion-reduce:transition-none"
              >
                <span>{eventStatus.canRegister ? 'Register Your Team' : 'Find My Ticket'}</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#tracks"
                className="inline-flex items-center justify-center min-h-[48px] px-7 text-sm font-medium border border-ink text-ink hover:bg-white/5 transition-colors"
              >
                See Tracks and Prizes
              </a>
            </div>
          </div>

          <div className="lg:col-span-4">
            <HeroBadge3D
              title={title}
              durationLabel={durationLabel}
              feeLabel={feeLabel}
              minTeamSize={minTeamSize}
              maxTeamSize={maxTeamSize}
              statusLabel={eventStatus.badgeStatus}
            />

            <aside
              aria-label="Event logistics"
              className="border border-ink bg-paper-2 p-5"
            >
            <div className="text-sm font-medium pb-3 mb-3 border-b border-rule flex justify-between text-ink">
              <span>Event Logistics</span>
              <span className={isPaid ? 'font-mono text-signal font-bold' : 'text-muted'}>
                {feeLabel}
              </span>
            </div>
            <dl className="divide-y divide-rule text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted">When</dt>
                <dd className="font-mono font-medium text-right">{formattedDate}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted">Where</dt>
                <dd className="font-medium text-right truncate max-w-[200px]" title={venueName}>
                  {venueName || 'TEC Auditorium, Chennai'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted">Team Size</dt>
                <dd className="font-mono font-medium text-right">
                  {minTeamSize} to {maxTeamSize} Students
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted">Prize Pool</dt>
                <dd className="font-mono font-bold text-right text-signal">
                  {prizePool || '₹1,20,000+'}
                </dd>
              </div>
            </dl>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
