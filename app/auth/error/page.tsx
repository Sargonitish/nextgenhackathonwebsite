import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Award, Home } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Authentication Error',
  robots: {
    index: false,
    follow: false,
  },
};

const ERROR_MESSAGES: Record<string, { title: string; description: string }> = {
  access_denied: {
    title: 'Google Sign-In Cancelled',
    description:
      'You cancelled the Google sign-in request or denied permission. You can try again anytime or use manual verification.',
  },
  state_mismatch: {
    title: 'Session State Expired',
    description:
      'Your sign-in session expired or cookies were blocked during the redirect. Please return to the page and try signing in again.',
  },
  oauth_callback_error: {
    title: 'OAuth Callback Failed',
    description:
      'We could not complete verification with Google. Please try again in a standard browser tab.',
  },
  unable_to_link_account: {
    title: 'Account Linking Failed',
    description:
      'This Google account could not be linked to your session. Please sign out and try again.',
  },
  email_not_found: {
    title: 'Email Not Provided',
    description:
      'Google did not return a verified email address for this account. Please use another Google account.',
  },
};

const DEFAULT_ERROR = {
  title: 'Authentication Could Not Be Completed',
  description:
    'Something went wrong while signing in with Google. Please try again or use your email and Team ID where supported.',
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawCode = (resolvedSearchParams?.error || '').trim().toLowerCase();
  const safeCode = /^[a-z0-9_.-]{1,64}$/.test(rawCode) ? rawCode : 'unknown_error';
  const info = ERROR_MESSAGES[safeCode] || DEFAULT_ERROR;

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-lg border border-rule bg-[#12141C] p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 shrink-0 border border-red-500/40 bg-red-500/10 flex items-center justify-center text-red-400">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              Auth Error // {safeCode}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-offwhite">
              {info.title}
            </h1>
          </div>
        </div>

        <p className="font-mono text-xs sm:text-sm leading-relaxed text-offwhite/75">
          {info.description}
        </p>

        <div className="pt-2 border-t border-rule flex flex-col sm:flex-row gap-3">
          <Link
            href="/register"
            className="min-h-[44px] px-4 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Register</span>
          </Link>
          <Link
            href="/certificate"
            className="min-h-[44px] px-4 border border-rule bg-[#161923] text-offwhite font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:border-signal transition-colors"
          >
            <Award className="w-4 h-4" aria-hidden="true" />
            <span>Certificate Portal</span>
          </Link>
          <Link
            href="/"
            className="min-h-[44px] px-4 border border-rule text-offwhite/80 font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:border-offwhite/50 hover:text-offwhite transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Home</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
