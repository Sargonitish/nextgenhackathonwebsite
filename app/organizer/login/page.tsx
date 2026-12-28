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

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-xl bg-signal/15 border border-signal/35 flex items-center justify-center text-signal">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold font-mono tracking-tight text-offwhite">
          Organizer Portal
        </h2>
        <p className="mt-2 text-center text-xs text-muted">
          Sign in to access desk check-in, rosters, and live participant ops
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#12141C] border border-rule py-8 px-6 sm:px-10 shadow-2xl rounded-2xl">
          {error && (
            <div
              className={`mb-6 p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-3 ${
                error.includes('waiting')
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {getErrorIcon()}
              <div className="leading-relaxed whitespace-pre-wrap">{error}</div>
            </div>
          )}

          {/* Google Sign-In for Super Admin-Approved Organizers */}
          <div className="space-y-2.5 mb-6">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
              Approved Organizers
            </div>
            <GoogleSignInButton
              onSuccess={handleGoogleSuccess}
              onError={(msg) => setError(msg)}
              label={googleLoading ? 'Verifying organizer approval...' : 'Continue with Google'}
              callbackURL={googleCallbackUrl}
            />
            {googleLoading && (
              <p className="text-[11px] font-mono text-signal flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking Super Admin approval status...
              </p>
            )}
          </div>

          <div className="relative flex items-center mb-6">
            <div className="flex-grow border-t border-rule" />
            <span className="mx-3 font-mono text-[10px] uppercase tracking-widest text-muted">
              Or username &amp; password
            </span>
            <div className="flex-grow border-t border-rule" />
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-mono text-slate-300 mb-1">
                Username or Email
              </label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="organizer / staff@college.edu"
                  className="w-full pl-10 pr-3 py-2 bg-navy border border-rule rounded-xl text-sm text-offwhite placeholder-slate-500 focus:outline-none focus:border-signal transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3 py-2 bg-navy border border-rule rounded-xl text-sm text-offwhite placeholder-slate-500 focus:outline-none focus:border-signal transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-signal hover:opacity-90 text-signal-ink font-bold text-sm tracking-wide shadow-lg transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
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
