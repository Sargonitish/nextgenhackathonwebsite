'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Award, Sparkles, Ticket } from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';

interface AuthGateProps {
  eventName: string;
  onGoogleSuccess: (user: GoogleVerifiedUser) => void;
  onManualMode: () => void;
}

export default function AuthGate({
  eventName,
  onGoogleSuccess,
  onManualMode,
}: AuthGateProps) {
  return (
    <main className="min-h-screen bg-navy text-offwhite font-inter px-4 py-10 sm:py-16 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg space-y-6">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] text-[14px] font-medium text-label-2 hover:text-offwhite transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 rounded-field px-1"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{eventName}</span>
          </Link>
        </div>

        <div className="rounded-card bg-surface border border-line p-6 sm:p-8 space-y-7">
          <div className="space-y-2.5">
            <p className="text-[13px] font-semibold text-yellow">
              Team registration
            </p>
            <h1 className="font-display text-[32px] sm:text-[38px] font-bold tracking-tight leading-[1.1] text-offwhite">
              Sign in to register
            </h1>
            <p className="text-[15px] text-label-2 leading-relaxed">
              Sign in with Google to prefill your leader details and link your Builder Pass to your account.
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-card bg-surface-raised border border-line">
            <GoogleSignInButton
              onSuccess={onGoogleSuccess}
              label="Continue with Google"
            />
          </div>

          <ul className="space-y-3.5 pt-1">
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-field bg-surface-raised border border-line flex items-center justify-center text-yellow shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="text-[14px] leading-snug pt-0.5">
                <span className="font-medium text-offwhite">Instant autofill</span>
                <p className="text-label-2 text-[13px] mt-0.5">
                  Your name and email fill in automatically for the team leader card.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-field bg-surface-raised border border-line flex items-center justify-center text-yellow shrink-0">
                <Ticket className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="text-[14px] leading-snug pt-0.5">
                <span className="font-medium text-offwhite">Permanent check-in pass</span>
                <p className="text-label-2 text-[13px] mt-0.5">
                  Reopen your QR ticket on any device or from your participant hub.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-field bg-surface-raised border border-line flex items-center justify-center text-yellow shrink-0">
                <Award className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="text-[14px] leading-snug pt-0.5">
                <span className="font-medium text-offwhite">Verified certificates</span>
                <p className="text-label-2 text-[13px] mt-0.5">
                  Download your QR-verified certificate directly after the event.
                </p>
              </div>
            </li>
          </ul>

          <div className="pt-5 border-t border-line flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onManualMode}
              className="min-h-[44px] px-4 rounded-field border border-line bg-surface-raised text-[14px] font-medium text-offwhite hover:border-white/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
            >
              Register Without Google
            </button>
            <Link
              href="/find-registration"
              className="min-h-[44px] px-2 inline-flex items-center justify-center text-[14px] font-medium text-label-2 hover:text-offwhite transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 rounded-field"
            >
              Find my existing pass
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
