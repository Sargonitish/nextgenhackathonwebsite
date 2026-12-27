'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Home,
  Loader2,
  LogOut,
  MessageSquare,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Ticket,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

interface MeResponse {
  user: { email: string; name: string; avatar?: string };
  activeEvent: { name: string; slug: string } | null;
  registration: {
    teamId: string;
    teamName: string;
    track: string;
    status: string;
    paymentStatus: string;
    paymentAmount: number;
    paymentRejectionReason?: string | null;
    checkedIn: boolean;
    token: string | null;
    isLeader?: boolean;
    members: { name: string; email: string; isLeader: boolean; present: boolean }[];
  } | null;
  certificates: {
    certId: string;
    memberName: string;
    teamName: string;
    track: string;
    verifyToken: string;
    revoked: boolean;
    issuedAt: string;
    eventName: string | null;
    eventSlug: string | null;
  }[];
}

function ParticipantJourneyStepper({
  registration,
  hasCertificate,
}: {
  registration: MeResponse['registration'];
  hasCertificate: boolean;
}) {
  const paymentStatus = registration?.paymentStatus || 'pending';
  const isRegistered = Boolean(registration);
  const paymentDone =
    isRegistered && (paymentStatus === 'free' || paymentStatus === 'verified');
  const paymentError = isRegistered && paymentStatus === 'rejected';
  const hasQr = Boolean(registration?.token);
  const isCheckedIn = Boolean(registration?.checkedIn);

  const paymentLabel = !isRegistered
    ? 'Payment Verified'
    : paymentStatus === 'free'
      ? 'Free Pass'
      : paymentStatus === 'verified'
        ? 'Payment Verified'
        : paymentStatus === 'rejected'
          ? 'Action Needed'
          : 'Pending Review';

  const stages = [
    {
      key: 'registered',
      label: 'Registered',
      detail: isRegistered ? registration?.teamId : 'Submit team',
      state: isRegistered ? ('done' as const) : ('active' as const),
      icon: CheckCircle2,
    },
    {
      key: 'payment',
      label: paymentLabel,
      detail: !isRegistered
        ? 'Awaiting team'
        : paymentDone
          ? 'Cleared'
          : paymentError
            ? 'Resubmit receipt'
            : 'Under review',
      state: paymentDone
        ? ('done' as const)
        : paymentError
          ? ('error' as const)
          : isRegistered
            ? ('active' as const)
            : ('upcoming' as const),
      icon: paymentDone ? CheckCircle2 : paymentError ? ShieldAlert : Clock,
    },
    {
      key: 'qr',
      label: 'QR Ticket Ready',
      detail: hasQr ? 'Unlocked' : 'Locked until verified',
      state: hasQr ? ('done' as const) : ('upcoming' as const),
      icon: QrCode,
    },
    {
      key: 'checkin',
      label: 'Checked In',
      detail: isCheckedIn ? 'Desk verified' : hasQr ? 'Ready for desk scan' : 'Pending pass',
      state: isCheckedIn ? ('done' as const) : hasQr ? ('active' as const) : ('upcoming' as const),
      icon: UserCheck,
    },
    {
      key: 'results',
      label: 'Results & Certificate',
      detail: hasCertificate ? 'Issued' : isCheckedIn ? 'Eligible / View results' : 'Post-event',
      state: hasCertificate
        ? ('done' as const)
        : isCheckedIn
          ? ('active' as const)
          : ('upcoming' as const),
      icon: Award,
    },
  ];

  return (
    <section
      aria-label="Participant journey progress"
      className="border border-rule bg-[#12141C] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-mono text-xs uppercase tracking-widest text-signal font-bold">
          Participant Journey
        </h2>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <Link href="/results" className="text-offwhite/75 hover:text-signal underline">
            View Results
          </Link>
          <Link href="/certificate" className="text-offwhite/75 hover:text-signal underline">
            Certificate Portal
          </Link>
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          const cardStyle =
            stage.state === 'done'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : stage.state === 'error'
                ? 'border-red-500/50 bg-red-500/10 text-red-300'
                : stage.state === 'active'
                  ? 'border-signal/60 bg-signal/10 text-signal'
                  : 'border-rule bg-[#0A0B0F] text-offwhite/50';

          return (
            <li
              key={stage.key}
              className={`border p-3 flex flex-col justify-between gap-2 ${cardStyle}`}
            >
              <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                <span>Step {index + 1}</span>
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-xs font-bold leading-snug text-offwhite">
                  {stage.label}
                </p>
                <p className="font-mono text-[10px] opacity-80 mt-0.5 truncate">
                  {stage.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function ParticipantDashboardPage() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const {
    user,
    loading: authLoading,
    authExpired,
    login,
    logout,
    markAuthExpired,
    clearAuthExpired,
  } = useStudentAuth();
  const [data, setData] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const loadDashboard = useCallback(
    async (token?: string, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const headers: Record<string, string> = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch('/api/public/me', { headers, credentials: 'include' });
        if (res.status === 401) {
          setData(null);
          if (user || token) {
            setSessionExpired(true);
            markAuthExpired();
          }
          return;
        }
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load participant dashboard');
        }
        setSessionExpired(false);
        clearAuthExpired();
        setData(json);
      } catch (err: any) {
        if (!silent) {
          setError(err.message || 'Network error');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [user, markAuthExpired, clearAuthExpired]
  );

  useEffect(() => {
    if (!authLoading) {
      loadDashboard(user?.token);
    }
  }, [authLoading, user?.token, user?.email, loadDashboard]);

  const isPendingPayment = Boolean(data?.registration?.paymentStatus === 'pending');

  const { setLiveEnabled, updatedLabel } = useLiveRefresh({
    onRefresh: () => loadDashboard(user?.token, true),
    intervalMs: 10_000,
    initialEnabled: isPendingPayment,
  });

  useEffect(() => {
    setLiveEnabled(isPendingPayment);
  }, [isPendingPayment, setLiveEnabled]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    setSessionExpired(false);
    clearAuthExpired();
    await login(gUser);
    await loadDashboard(gUser.token);
  };

  const showExpiredBanner = sessionExpired || authExpired;

  const isTeamLeader = data?.registration
    ? data.registration.isLeader ??
      data.registration.members.some(
        (m) => m.isLeader && m.email.toLowerCase() === data.user.email.toLowerCase()
      )
    : false;

  const hasActiveCertificate = Boolean(
    data?.certificates?.some((cert) => !cert.revoked)
  );

  return (
    <main className="min-h-screen bg-[#0A0B0F] text-offwhite px-4 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-rule pb-6">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-signal">
              Participant Hub
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Your Pass, Status &amp; Certificates
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/submit"
              className="min-h-[40px] px-3.5 border border-signal/50 bg-signal/10 text-signal hover:bg-signal hover:text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              Submit Project
            </Link>
            <Link
              href="/results"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              Results
            </Link>
            <Link
              href="/review"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              Reviews
            </Link>
            <Link
              href="/certificate"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              Certificates
            </Link>
            <Link
              href="/"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-signal hover:text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Home
            </Link>
            {(data || user) && (
              <button
                type="button"
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true);
                  await logout();
                  setData(null);
                  setSessionExpired(false);
                  setSigningOut(false);
                }}
                className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-red-500/60 hover:text-red-400 font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {signingOut ? 'Signing Out...' : 'Sign Out'}
              </button>
            )}
          </div>
        </div>

        {authLoading || loading ? (
          <div className="border border-rule bg-[#12141C] p-10 flex items-center justify-center gap-3 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" aria-hidden="true" />
            <span>Loading your participant profile...</span>
          </div>
        ) : !data ? (
          <div className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-5">
            {showExpiredBanner && (
              <div
                role="alert"
                className="border border-amber-500/50 bg-amber-500/10 p-4 flex items-start gap-3"
              >
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-display text-sm font-bold text-offwhite">
                    Your Google sign-in session expired
                  </p>
                  <p className="font-mono text-xs text-offwhite/75 leading-relaxed">
                    Please sign in again with Google to refresh your session and view your live team pass, payment review status, and certificates.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold">
                {showExpiredBanner ? 'Reconnect your Google account' : 'Sign in with Google'}
              </h2>
              <p className="font-mono text-xs text-offwhite/70">
                Use the Google account linked to your team registration to view your QR pass, payment verification status, and issued certificates.
              </p>
            </div>
            <GoogleSignInButton
              onSuccess={handleGoogleSuccess}
              label={showExpiredBanner ? 'Sign in again with Google' : 'Continue with Google'}
            />
            <div className="pt-2 border-t border-rule flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <Link href="/find-registration" className="text-signal hover:underline">
                Recover pass with email and phone
              </Link>
              <Link href="/register" className="text-offwhite/75 hover:text-offwhite">
                Register a new team
              </Link>
            </div>
            {error && (
              <p className="font-mono text-xs text-red-400">{error}</p>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Identity Summary */}
            <div className="border border-rule bg-[#12141C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-offwhite/60">
                  Signed In As
                </p>
                <p className="font-display text-lg font-bold text-offwhite">
                  {data.user.name || 'Participant'}
                </p>
                <p className="font-mono text-xs text-offwhite/70">{data.user.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {data.registration && (
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={async () => {
                      setSigningOut(true);
                      await logout();
                      router.push('/register');
                    }}
                    className="min-h-[40px] px-3.5 border border-rule bg-[#161923] text-offwhite/85 font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal hover:text-offwhite transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Register with Another Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => loadDashboard(user?.token)}
                  className="min-h-[40px] px-3.5 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </div>

            {/* Unified Journey Stepper */}
            <ParticipantJourneyStepper
              registration={data.registration}
              hasCertificate={hasActiveCertificate}
            />

            {/* Active Event Registration */}
            <section className="border border-rule bg-[#12141C] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-signal" aria-hidden="true" />
                  <span>{data.activeEvent?.name || 'Active Edition'} Registration</span>
                </h2>
                {data.registration && (
                  <span className="font-mono text-xs px-2.5 py-1 border border-rule bg-[#161923] text-signal font-bold">
                    {data.registration.teamId}
                  </span>
                )}
              </div>

              {!data.registration ? (
                <div className="space-y-4 pt-2">
                  <p className="font-mono text-xs text-offwhite/70">
                    No team registration found for {data.user.email} in the current edition.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Link
                      href="/register"
                      className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                    >
                      Register Your Team
                    </Link>
                    <Link
                      href="/find-registration"
                      className="min-h-[44px] px-4 border border-rule text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal transition-colors"
                    >
                      Find Existing Pass
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="border border-rule bg-[#0A0B0F] p-3.5">
                      <p className="font-mono text-[10px] uppercase text-offwhite/50">Team</p>
                      <p className="font-display font-bold text-sm mt-1">
                        {data.registration.teamName}
                      </p>
                      <p className="font-mono text-[11px] text-offwhite/65 mt-0.5">
                        {data.registration.track}
                      </p>
                    </div>
                    <div className="border border-rule bg-[#0A0B0F] p-3.5">
                      <p className="font-mono text-[10px] uppercase text-offwhite/50">
                        Payment Status
                      </p>
                      <p className="font-mono text-xs font-bold uppercase mt-1 flex items-center gap-1.5">
                        {data.registration.paymentStatus === 'verified' ||
                        data.registration.paymentStatus === 'free' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                        ) : data.registration.paymentStatus === 'rejected' ? (
                          <ShieldAlert className="w-4 h-4 text-red-400" aria-hidden="true" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
                        )}
                        <span>{data.registration.paymentStatus}</span>
                      </p>
                    </div>
                    <div className="border border-rule bg-[#0A0B0F] p-3.5">
                      <p className="font-mono text-[10px] uppercase text-offwhite/50">
                        Desk Check-In
                      </p>
                      <p className="font-mono text-xs font-bold uppercase mt-1">
                        {data.registration.checkedIn ? 'Checked In' : 'Not Checked In Yet'}
                      </p>
                    </div>
                  </div>

                  {/* Live Pending / Rejected Payment Guidance */}
                  {data.registration.paymentStatus === 'pending' && (
                    <div className="border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-mono text-xs font-bold text-amber-300">
                          Payment verification in progress (Auto-syncing: {updatedLabel})
                        </p>
                        <p className="font-mono text-[11px] text-offwhite/75">
                          Once an organizer verifies your UPI receipt, your QR entry pass unlocks automatically here and by email.
                        </p>
                      </div>
                    </div>
                  )}

                  {data.registration.paymentStatus === 'rejected' && (
                    <div className="border border-red-500/40 bg-red-500/10 p-4 space-y-2">
                      <p className="font-mono text-xs font-bold text-red-300">
                        Payment verification was rejected
                      </p>
                      {data.registration.paymentRejectionReason && (
                        <p className="font-mono text-[11px] text-red-200">
                          Reason: {data.registration.paymentRejectionReason}
                        </p>
                      )}
                      {isTeamLeader ? (
                        <p className="font-mono text-[11px] text-offwhite/80">
                          As the team leader, open your payment page below to submit a corrected UTR and screenshot without registering again.
                        </p>
                      ) : (
                        <p className="font-mono text-[11px] text-amber-300">
                          Only the team leader can resubmit payment details. Please ask your team leader to sign in and upload a new UTR and screenshot.
                        </p>
                      )}
                    </div>
                  )}

                  {data.registration.members.length > 0 && (
                    <div className="border border-rule bg-[#0A0B0F] p-4 space-y-2">
                      <p className="font-mono text-[10px] uppercase text-offwhite/50 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        Team Roster ({data.registration.members.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {data.registration.members.map((m) => (
                          <div
                            key={m.email}
                            className="text-xs font-mono flex items-center justify-between border border-rule/60 px-3 py-2"
                          >
                            <span className="truncate">
                              {m.name} {m.isLeader ? '(Leader)' : ''}
                            </span>
                            <span className="text-[10px] uppercase text-offwhite/60">
                              {m.present ? 'Present' : 'Registered'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    {data.registration.token ? (
                      <Link
                        href={`/register/success/${encodeURIComponent(data.registration.teamId)}?token=${encodeURIComponent(data.registration.token)}`}
                        className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                      >
                        <QrCode className="w-4 h-4" aria-hidden="true" />
                        Open QR Ticket Pass
                      </Link>
                    ) : data.registration.paymentStatus === 'rejected' && isTeamLeader ? (
                      <Link
                        href={`/register/success/${encodeURIComponent(data.registration.teamId)}?status=rejected&amount=${encodeURIComponent(String(data.registration.paymentAmount || 0))}&reason=${encodeURIComponent(data.registration.paymentRejectionReason || '')}`}
                        className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                      >
                        Resubmit Payment Details
                      </Link>
                    ) : (
                      <Link
                        href={`/register/success/${encodeURIComponent(data.registration.teamId)}?status=${encodeURIComponent(data.registration.paymentStatus)}&amount=${encodeURIComponent(String(data.registration.paymentAmount || 0))}&reason=${encodeURIComponent(data.registration.paymentRejectionReason || '')}`}
                        className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                      >
                        View Live Payment Status
                      </Link>
                    )}

                    <Link
                      href="/results"
                      className="min-h-[44px] px-4 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal transition-colors"
                    >
                      <Trophy className="w-4 h-4" aria-hidden="true" />
                      Results &amp; Leaderboard
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* Issued Certificates */}
            <section className="border border-rule bg-[#12141C] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Award className="w-5 h-5 text-signal" aria-hidden="true" />
                  <span>Your Certificates</span>
                </h2>
                <Link
                  href="/certificate"
                  className="font-mono text-xs text-signal hover:underline inline-flex items-center gap-1"
                >
                  Open Certificate Portal
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {data.certificates.length === 0 ? (
                <p className="font-mono text-xs text-offwhite/65">
                  No certificates have been issued for {data.user.email} yet. Once certificates are enabled for your edition, claim yours in the Certificate Portal.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.certificates.map((cert) => (
                    <div
                      key={cert.certId}
                      className="border border-rule bg-[#0A0B0F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-display font-bold text-sm">
                          {cert.eventName || 'Hackathon Edition'}
                        </p>
                        <p className="font-mono text-xs text-offwhite/70">
                          {cert.certId} / {cert.teamName}
                        </p>
                        {cert.revoked && (
                          <p className="font-mono text-[11px] text-red-400 mt-1">
                            Certificate revoked by the organizing committee. Downloads are disabled. Contact event staff for assistance.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!cert.revoked && (
                          <Link
                            href={
                              cert.eventSlug
                                ? `/certificate?event=${encodeURIComponent(cert.eventSlug)}`
                                : '/certificate'
                            }
                            className="min-h-[38px] px-3.5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
                          >
                            Download
                          </Link>
                        )}
                        <Link
                          href={`/verify/${encodeURIComponent(cert.certId)}?token=${encodeURIComponent(cert.verifyToken)}`}
                          className="min-h-[38px] px-3.5 border border-rule text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 hover:border-signal"
                        >
                          Verify
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
