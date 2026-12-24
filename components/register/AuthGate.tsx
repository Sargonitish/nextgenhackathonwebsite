'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Award, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';

interface AuthGateProps {
  eventName: string;
  onGoogleSuccess: (user: GoogleVerifiedUser) => void;
}

export default function AuthGate({
  eventName,
  onGoogleSuccess,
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
              Verify with Google to register
            </h1>
            <p className="text-[15px] text-label-2 leading-relaxed">
              Team leaders must sign in with a verified Google account. This binds your team registration, UPI receipt uploads, and official QR pass securely to your email.
            </p>
          </div>

          <div className="p-4 sm:p-5 rounded-card bg-surface-raised border border-line space-y-3">
            <div className="flex items-center gap-2 text-[12px] font-medium text-offwhite">
              <ShieldCheck className="w-4 h-4 text-yellow shrink-0" aria-hidden="true" />
              <span>Use your personal or college Google account</span>
            </div>
            <GoogleSignInButton
              onSuccess={onGoogleSuccess}
              label="Continue with Google"
            />
            <p className="text-[12px] text-label-3 leading-relaxed">
              Member 1 (Team Leader) email will match your signed-in Google account automatically. Only the team leader needs to sign in to register the full squad.
            </p>
          </div>

          <ul className="space-y-3.5 pt-1">
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-field bg-surface-raised border border-line flex items-center justify-center text-yellow shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="text-[14px] leading-snug pt-0.5">
                <span className="font-medium text-offwhite">Instant autofill</span>
                <p className="text-label-2 text-[13px] mt-0.5">
                  Your name and verified email fill in automatically for the team leader card.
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
                  Track payment review live and reopen your QR ticket from any device.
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
                  Claim and download QR-verified certificates from your Participant Hub after check-in.
                </p>
              </div>
            </li>
          </ul>

          <div className="pt-5 border-t border-line flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <Link
              href="/me"
              className="min-h-[44px] px-4 rounded-field border border-line bg-surface-raised text-[14px] font-medium text-offwhite hover:border-yellow/60 hover:text-yellow transition-colors inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60"
            >
              Open Participant Hub
            </Link>
            <Link
              href="/find-registration"
              className="min-h-[44px] px-4 rounded-field border border-line bg-navy text-[14px] font-medium text-label-2 hover:text-offwhite hover:border-white/25 transition-colors inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60"
            >
              Find my existing pass
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
