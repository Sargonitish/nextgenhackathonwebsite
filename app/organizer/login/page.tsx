'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  User,
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Clock,
  XCircle,
  Ban,
  ArrowLeft,
} from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';

function OrganizerLoginContent() {
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || searchParams.get('next') || '/organizer';
  const redirectUrl =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/organizer';
  const googleReturn = searchParams.get('google') === '1';

  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleCallbackUrl, setGoogleCallbackUrl] = useState<string | undefined>(
    undefined
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setGoogleCallbackUrl(
        `${window.location.origin}/organizer/login?google=1&redirect=${encodeURIComponent(
          redirectUrl
        )}`
      );
    }
  }, [redirectUrl]);

  const exchangeGoogleSession = useCallback(
    async (googleToken?: string) => {
      setError(null);
      setGoogleLoading(true);
      try {
        const res = await fetch('/api/organizer/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(googleToken ? { googleToken } : {}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Google sign-in failed');
        }
        window.location.href = redirectUrl;
      } catch (err: any) {
        setError(err.message || 'Google authentication failed');
      } finally {
        setGoogleLoading(false);
      }
    },
    [redirectUrl]
  );

  // Complete Better Auth OAuth redirect flow when returning with ?google=1
  useEffect(() => {
    if (googleReturn) {
      exchangeGoogleSession();
    }
  }, [googleReturn, exchangeGoogleSession]);

  const handleGoogleSuccess = (gUser: GoogleVerifiedUser) => {
    exchangeGoogleSession(gUser.token);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/organizer/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernameOrEmail, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to sign in');
      }

      window.location.href = redirectUrl;
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const getErrorIcon = () => {
    if (!error) return null;
    if (error.includes('waiting for') || error.includes('pending')) {
      return <Clock className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />;
    }
    if (error.includes('rejected')) {
      return <XCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />;
    }
    if (error.includes('revoked') || error.includes('suspended') || error.includes('locked')) {
      return <Ban className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />;
    }
    return <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />;
  };

  return (
    <div className="min-h-screen bg-navy text-offwhite flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative selection:bg-signal/30">
      <div className="absolute top-6 left-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-mono text-muted hover:text-signal transition"
        >
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
      </div>

      <div className="portal-shell sm:mx-auto sm:w-full sm:max-w-md bg-transparent">
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-2xl bg-[#EA580C]/15 border border-[#EA580C]/35 flex items-center justify-center text-[var(--portal-accent-text)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
        <h1 className="mt-4 text-center font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--portal-label)]">
          Organizer Portal
        </h1>
        <p className="mt-2 text-center text-sm text-[var(--portal-label-2)]">
          Sign in to access desk check-in, rosters, and live participant ops.
        </p>
      </div>

      <div className="portal-shell mt-7 sm:mx-auto sm:w-full sm:max-w-md bg-transparent">
        <div className="bg-[var(--portal-surface)] border border-[var(--portal-hairline-strong)] py-8 px-6 sm:px-8 shadow-2xl rounded-2xl">
          {error && (
            <div
              className={`mb-6 p-4 rounded-xl border text-sm flex items-start gap-3 ${
                error.includes('waiting')
                  ? 'bg-amber-500/10 border-amber-500/30 text-[var(--portal-warning)]'
                  : 'bg-red-500/10 border-red-500/30 text-[var(--portal-danger)]'
              }`}
            >
              {getErrorIcon()}
              <div className="leading-relaxed whitespace-pre-wrap">{error}</div>
            </div>
          )}

          {/* Google Sign-In for Super Admin-Approved Organizers */}
          <div className="space-y-2.5 mb-6 max-w-full overflow-hidden">
            <div className="text-xs font-medium text-[var(--portal-label-2)]">
              Approved Organizers
            </div>
            <GoogleSignInButton
              onSuccess={handleGoogleSuccess}
              onError={(msg) => setError(msg)}
              label={googleLoading ? 'Verifying organizer approval...' : 'Continue with Google'}
              callbackURL={googleCallbackUrl}
            />
            {googleLoading && (
              <p className="text-xs text-[var(--portal-accent-text)] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking Super Admin approval status...
              </p>
            )}
          </div>

          <div className="relative flex items-center mb-6">
            <div className="flex-grow border-t border-[var(--portal-hairline)]" />
            <span className="mx-3 text-xs text-[var(--portal-label-2)]">
              Or sign in with password
            </span>
            <div className="flex-grow border-t border-[var(--portal-hairline)]" />
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-[13px] font-medium text-[var(--portal-label)] mb-1.5">
                Username or Email
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--portal-label-2)]" />
                <input
                  type="text"
                  required
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="organizer or staff@college.edu"
                  className="w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-[var(--portal-elevated)] border border-[var(--portal-hairline-strong)] rounded-xl text-sm text-[var(--portal-label)] placeholder:text-[var(--portal-label-2)] focus:outline-none focus:border-[#EA580C] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[var(--portal-label)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--portal-label-2)]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] pl-10 pr-3 py-2.5 bg-[var(--portal-elevated)] border border-[var(--portal-hairline-strong)] rounded-xl text-sm text-[var(--portal-label)] placeholder:text-[var(--portal-label-2)] focus:outline-none focus:border-[#EA580C] transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--portal-accent-fill)] hover:opacity-95 text-white font-semibold text-sm transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>
                  Enter Portal <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-rule flex flex-col gap-3 text-center text-xs text-muted font-mono">
            <div>
              Need access?{' '}
              <Link
                href="/organizer/signup"
                className="text-signal hover:opacity-90 font-semibold underline underline-offset-4"
              >
                Apply for Organizer Access
              </Link>
            </div>
            <div>
              Evaluating HackX?{' '}
              <Link
                href="/demo"
                className="text-offwhite hover:text-signal underline underline-offset-4 transition"
              >
                Try the Read-Only Organizer &amp; Check-In Demo
              </Link>
            </div>
            <div>
              Administrator?{' '}
              <Link
                href="/admin/login"
                className="text-slate-500 hover:text-slate-300 transition"
              >
                Admin 2FA Terminal &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrganizerLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-navy flex items-center justify-center text-signal font-mono text-xs">
          Loading organizer portal...
        </div>
      }
    >
      <OrganizerLoginContent />
    </Suspense>
  );
}
