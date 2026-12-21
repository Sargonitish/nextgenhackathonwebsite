'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Home,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';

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

export default function ParticipantDashboardPage() {
  const { user, loading: authLoading, login, logout } = useStudentAuth();
  const [data, setData] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (token?: string) => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/public/me', { headers, credentials: 'include' });
      if (res.status === 401) {
        setData(null);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load participant dashboard');
      }
      setData(json);
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      loadDashboard(user?.token);
    }
  }, [authLoading, user?.token, user?.email, loadDashboard]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    await login(gUser);
    await loadDashboard(gUser.token);
  };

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
          <div className="flex items-center gap-2">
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
                onClick={() => {
                  logout();
                  setData(null);
                }}
                className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/80 hover:border-red-500/60 hover:text-red-400 font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            )}
          </div>
        </div>

        {authLoading || loading ? (
          <div className="border border-rule bg-[#12141C] p-10 flex items-center justify-center gap-3 font-mono text-xs text-offwhite/70">
            <Loader2 className="w-4 h-4 animate-spin text-signal" />
            <span>Loading your participant profile...</span>
          </div>
        ) : !data ? (
          <div className="border border-rule bg-[#12141C] p-6 sm:p-8 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold">Sign in with Google</h2>
              <p className="font-mono text-xs text-offwhite/70">
                Use the same Google account you registered with to view your QR pass, payment verification status, and issued certificates.
              </p>
            </div>
            <GoogleSignInButton
              onSuccess={handleGoogleSuccess}
              label="Continue with Google"
            />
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
              <button
                type="button"
                onClick={() => loadDashboard(user?.token)}
                className="min-h-[40px] px-3.5 border border-rule bg-[#161923] text-offwhite font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-signal transition-colors self-start sm:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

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
                  <Link
                    href="/register"
                    className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                  >
                    Register Your Team
                  </Link>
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
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : data.registration.paymentStatus === 'rejected' ? (
                          <ShieldAlert className="w-4 h-4 text-red-400" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-400" />
                        )}
                        <span>{data.registration.paymentStatus}</span>
                      </p>
                      {data.registration.status === 'waitlisted' && (
                        <p className="font-mono text-[11px] text-amber-400 mt-1">
                          Waitlisted
                        </p>
                      )}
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
                    ) : (
                      <Link
                        href={`/register/success/${encodeURIComponent(data.registration.teamId)}?status=${encodeURIComponent(data.registration.paymentStatus)}&amount=${data.registration.paymentAmount || 0}&reason=${encodeURIComponent(data.registration.paymentRejectionReason || '')}`}
                        className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                      >
                        View Payment Status
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Issued Certificates */}
            <section className="border border-rule bg-[#12141C] p-6 space-y-4">
              <div className="flex items-center justify-between">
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
                  No certificates have been issued for {data.user.email} yet.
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
                            Revoked
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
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
