'use client';

import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Award,
  QrCode,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';

export interface JourneyStepperProps {
  paymentStatus: 'free' | 'pending' | 'verified' | 'rejected';
  hasToken: boolean;
  checkedIn: boolean;
}

export function JourneyStepper({
  paymentStatus,
  hasToken,
  checkedIn,
}: JourneyStepperProps) {
  const paymentDone = paymentStatus === 'free' || paymentStatus === 'verified';
  const paymentLabel =
    paymentStatus === 'free'
      ? 'Free Pass'
      : paymentStatus === 'verified'
        ? 'Payment Verified'
        : paymentStatus === 'rejected'
          ? 'Action Needed'
          : 'Pending Review';

  const steps = [
    {
      key: 'registered',
      label: 'Registered',
      status: 'done' as const,
      icon: CheckCircle2,
    },
    {
      key: 'payment',
      label: paymentLabel,
      status: paymentDone
        ? ('done' as const)
        : paymentStatus === 'rejected'
          ? ('error' as const)
          : ('active' as const),
      icon: paymentDone ? CheckCircle2 : paymentStatus === 'rejected' ? ShieldAlert : Clock,
    },
    {
      key: 'qr',
      label: 'QR Ticket Ready',
      status: hasToken ? ('done' as const) : ('upcoming' as const),
      icon: QrCode,
    },
    {
      key: 'checkin',
      label: 'Checked In',
      status: checkedIn ? ('done' as const) : hasToken ? ('active' as const) : ('upcoming' as const),
      icon: UserCheck,
    },
    {
      key: 'results',
      label: 'Results & Certificate',
      status: checkedIn ? ('active' as const) : ('upcoming' as const),
      icon: Award,
    },
  ];

  return (
    <nav
      aria-label="Participant journey progress"
      className="w-full border border-line bg-[#0c223f]/80 p-4 font-mono"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[10px] uppercase tracking-widest text-yellow font-bold">
          Registration Lifecycle
        </span>
        <Link
          href="/me"
          className="text-[10px] uppercase tracking-wider text-offwhite/75 hover:text-yellow underline"
        >
          Open Participant Hub
        </Link>
      </div>
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {steps.map((step, idx) => {
          const Icon = step.icon;
          const borderClass =
            step.status === 'done'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : step.status === 'error'
                ? 'border-red-500/50 bg-red-500/10 text-red-300'
                : step.status === 'active'
                  ? 'border-yellow/50 bg-yellow/10 text-yellow'
                  : 'border-line bg-navy/60 text-offwhite/45';

          return (
            <li
              key={step.key}
              className={`border p-2.5 flex flex-col gap-1.5 ${borderClass}`}
            >
              <div className="flex items-center justify-between text-[10px]">
                <span>0{idx + 1}</span>
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </div>
              <span className="text-[11px] font-bold leading-tight">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
