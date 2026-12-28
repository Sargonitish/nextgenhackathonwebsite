'use client';

import { Suspense, useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { EventCertificateConfig } from '@/db/schema';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import CertificateCanvas from '@/components/shared/CertificateCanvas';
import { useStudentAuth } from '@/context/StudentAuthContext';

function extractVerifyToken(verifyUrl: string): string {
  try {
    return new URL(verifyUrl).searchParams.get('token') || '';
  } catch {
    return '';
  }
}

interface PublicCertEvent {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  eligibility: EventCertificateConfig['eligibility'];
  issuerName: string;
  issueDate: string;
  publicNote: string;
}

interface LookupResult {
  certificate: {
    certId: string;
    memberName: string;
    memberEmail: string;
    teamCode: string;
    teamName: string;
    track: string;
    college: string;
    department: string;
    year: string;
    issuedAt: string;
    downloadProof: string;
  };
  config: EventCertificateConfig;
  event: {
    id: string;
    name: string;
    slug: string;
  };
  verifyUrl: string;
}

function eligibilityLabel(el: PublicCertEvent['eligibility']): string {
  if (el === 'checked_in_members') return 'Checked-in participants';
  if (el === 'checked_in_teams') return 'Checked-in teams';
  return 'Verified teams';
}

function CertificatePortalContent() {
  const searchParams = useSearchParams();
  const initialSlug = searchParams.get('event') || '';
  const {
    user,
    loading: authLoading,
    authExpired,
    login,
    markAuthExpired,
    clearAuthExpired,
  } = useStudentAuth();

  const [events, setEvents] = useState<PublicCertEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [email, setEmail] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const autoLookedUpRef = useRef(false);

  const loadSampleCertificate = () => {
    const svgTemplate = encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1131" viewBox="0 0 1600 1131">
        <rect width="1600" height="1131" fill="#0A0B0F"/>
        <rect x="44" y="44" width="1512" height="1043" fill="#12141C" stroke="#EA580C" stroke-width="4"/>
        <rect x="64" y="64" width="1472" height="1003" fill="none" stroke="#2D3142" stroke-width="2"/>
        <text x="800" y="190" fill="#EA580C" font-family="sans-serif" font-size="28" font-weight="700" letter-spacing="8" text-anchor="middle">HACKX 2026 // OFFICIAL CREDENTIAL</text>
        <text x="800" y="290" fill="#F5F5F7" font-family="sans-serif" font-size="64" font-weight="700" text-anchor="middle">Certificate of Participation</text>
        <text x="800" y="390" fill="#A1A1A6" font-family="sans-serif" font-size="28" text-anchor="middle">This is proudly presented to</text>
        <line x1="420" y1="620" x2="1180" y2="620" stroke="#2D3142" stroke-width="2"/>
        <text x="800" y="810" fill="#A1A1A6" font-family="sans-serif" font-size="24" text-anchor="middle">for building and presenting an autonomous software prototype during the 24-hour sprint.</text>
        <line x1="220" y1="950" x2="540" y2="950" stroke="#A1A1A6" stroke-width="2"/>
        <text x="380" y="990" fill="#A1A1A6" font-family="sans-serif" font-size="20" text-anchor="middle">Faculty Coordinator</text>
        <line x1="640" y1="950" x2="960" y2="950" stroke="#A1A1A6" stroke-width="2"/>
        <text x="800" y="990" fill="#A1A1A6" font-family="sans-serif" font-size="20" text-anchor="middle">HackX Organizing Lead</text>
      </svg>`
    );

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://marvelzhack.vercel.app';

    setError(null);
    setIsSampleMode(true);
    setResult({
      certificate: {
        certId: 'HACKX-DEMO-0001',
        memberName: 'Aarav Sharma',
        memberEmail: 'aarav.demo@college.edu',
        teamCode: 'HACKX-DEMO-01',
        teamName: 'Agent Force',
        track: 'Autonomous AI & Intelligent Agents',
        college: 'Tagore Engineering College, Chennai',
        department: 'Computer Science',
        year: '3rd Year',
        issuedAt: new Date().toISOString(),
        downloadProof: '',
      },
      config: {
        enabled: true,
        templateUrl: `data:image/svg+xml;charset=utf-8,${svgTemplate}`,
        nameX: 50,
        nameY: 48,
        maxWidthPercent: 72,
        fontSize: 64,
        fontColor: '#F5F5F7',
        fontFamily: 'Space Grotesk',
        verifyEnabled: true,
        qrX: 84,
        qrY: 82,
        qrSize: 13,
        eligibility: 'checked_in_members',
        issuerName: 'HackX 2026 Organizing Committee',
        issueDate: '',
        publicNote: '',
        extraFields: [
          {
            key: 'college',
            label: 'College Name',
            enabled: true,
            x: 50,
            y: 61,
            fontSize: 28,
            fontColor: '#EA580C',
            maxWidthPercent: 76,
            prefix: '',
          },
          {
            key: 'teamName',
            label: 'Team Name',
            enabled: true,
            x: 50,
            y: 67,
            fontSize: 24,
            fontColor: '#A1A1A6',
            maxWidthPercent: 70,
            prefix: 'Team: ',
          },
        ],
      },
      event: {
        id: 'demo',
        name: 'HackX 2026 (Sample)',
        slug: 'hackx-2026-sample',
      },
      verifyUrl: `${origin}/demo`,
    });
  };

  useEffect(() => {
    if (searchParams.get('demo') === '1') {
      loadSampleCertificate();
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch('/api/public/certificate', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: PublicCertEvent[] = data.events || [];
        setEvents(list);
        if (list.length > 0) {
          const matched = initialSlug
            ? list.find((ev) => ev.slug.toLowerCase() === initialSlug.toLowerCase())
            : null;
          setSelectedEventId((matched || list[0]).id);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load certificate editions.');
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, [initialSlug]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  const performLookup = useCallback(
    async (
      payload: {
        googleCredential?: string;
        email?: string;
        teamCode?: string;
      },
      options?: { isGoogleAuth?: boolean }
    ) => {
      if (!selectedEventId) return;
      setSubmitting(true);
      setError(null);
      setResult(null);
      setIsSampleMode(false);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (payload.googleCredential) {
          headers.Authorization = `Bearer ${payload.googleCredential}`;
        }
        const res = await fetch('/api/public/certificate', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            eventId: selectedEventId,
            ...payload,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401 && options?.isGoogleAuth) {
            markAuthExpired();
            setError('Your Google sign-in session expired. Sign in again or use Email and Team ID.');
            return;
          }
          setError(data.error || 'Could not retrieve certificate.');
          return;
        }
        if (options?.isGoogleAuth) {
          clearAuthExpired();
        }
        setResult(data);
      } catch {
        setError('Network error while looking up certificate.');
      } finally {
        setSubmitting(false);
      }
    },
    [selectedEventId, markAuthExpired, clearAuthExpired]
  );

  // Automatically fetch certificate when returning from Better Auth OAuth or signed-in session
  useEffect(() => {
    if (
      autoLookedUpRef.current ||
      authLoading ||
      loadingEvents ||
      !selectedEventId ||
      !user ||
      authExpired ||
      searchParams.get('demo') === '1'
    ) {
      return;
    }
    autoLookedUpRef.current = true;
    performLookup(
      user.token ? { googleCredential: user.token } : {},
      { isGoogleAuth: true }
    );
  }, [authLoading, loadingEvents, selectedEventId, user, authExpired, searchParams, performLookup]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup({ email: email.trim(), teamCode: teamCode.trim() });
  };

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    clearAuthExpired();
    await login(gUser);
    performLookup(
      gUser.token ? { googleCredential: gUser.token } : {},
      { isGoogleAuth: true }
    );
  };

  const handleRecordDownload = async () => {
    if (!result || isSampleMode || !result.certificate.downloadProof) return;
    try {
      await fetch('/api/public/certificate/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          certId: result.certificate.certId,
          email: result.certificate.memberEmail,
          downloadProof: result.certificate.downloadProof,
        }),
      });
    } catch {
      // Non-blocking metrics update
    }
  };

  return (
    <div className="min-h-screen bg-navy text-offwhite font-inter">
      <header className="border-b border-rule bg-[#12141C]">
        <div className="mx-auto max-w-6xl px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-muted hover:text-signal transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-signal">
            <Award className="w-4 h-4" />
            <span>Certificate Portal</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-8 py-10 sm:py-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <div className="font-mono text-xs uppercase tracking-[0.16em] text-signal">
            VERIFIED CREDENTIALS
          </div>
          <h1 className="font-grotesk text-3xl sm:text-5xl font-bold tracking-tight text-offwhite">
            Download Your Certificate
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Select your hackathon edition, verify your participant identity, and download a
            QR-verified PNG or PDF certificate.
          </p>
        </div>

        {loadingEvents ? (
          <div className="border border-rule bg-[#12141C] p-10 flex items-center gap-3 font-mono text-xs text-muted">
            <Loader2 className="w-4 h-4 animate-spin text-signal" />
            Loading available certificate editions...
          </div>
        ) : events.length === 0 && !result ? (
          <div className="border border-rule bg-[#12141C] p-8 space-y-4">
            <h2 className="font-grotesk text-xl font-bold text-offwhite">
              Certificates Not Published Yet
            </h2>
            <p className="text-sm text-muted">
              No hackathon editions currently have public certificates enabled. Check back after
              the event concludes, or preview a sample certificate to see how the generator works.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={loadSampleCertificate}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Preview Sample Certificate</span>
              </button>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] px-5 border border-rule text-offwhite hover:border-signal font-mono text-xs font-bold uppercase tracking-wider"
              >
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Edition + Lookup */}
            <div className="lg:col-span-5 space-y-6">
              <div className="border border-rule bg-[#12141C] p-6 space-y-4">
                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-wider text-muted mb-2">
                    1. Select Event Edition
                  </label>
                  <div className="space-y-2">
                    {events.map((ev) => {
                      const active = ev.id === selectedEventId;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setSelectedEventId(ev.id);
                            setResult(null);
                            setError(null);
                          }}
                          className={`w-full text-left p-3.5 border transition-colors ${
                            active
                              ? 'border-signal bg-signal/10'
                              : 'border-rule bg-[#0A0B0F] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-grotesk font-semibold text-sm text-offwhite">
                              {ev.name}
                            </span>
                            {ev.isActive && (
                              <span className="px-2 py-0.5 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-muted">
                            Eligibility: {eligibilityLabel(ev.eligibility)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedEvent?.publicNote && (
                  <div className="p-3 border border-rule bg-[#0A0B0F] font-mono text-xs text-muted leading-relaxed">
                    {selectedEvent.publicNote}
                  </div>
                )}
              </div>

              <div className="border border-rule bg-[#12141C] p-6 space-y-5">
                <div className="space-y-3">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-signal">
                    2. Verify Identity
                  </div>
                  {user && !authExpired ? (
                    <div className="p-3.5 border border-rule bg-[#0A0B0F] space-y-2.5">
                      <div className="flex items-center gap-2 font-mono text-xs text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">Signed in as {user.email}</span>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          performLookup(
                            user.token ? { googleCredential: user.token } : {},
                            { isGoogleAuth: true }
                          )
                        }
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Fetching Certificate...</span>
                          </>
                        ) : (
                          <>
                            <Award className="w-4 h-4" aria-hidden="true" />
                            <span>Claim Certificate for This Account</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <>
                      {authExpired && (
                        <p className="font-mono text-[11px] text-amber-300">
                          Your Google session expired. Sign in again to claim your certificate.
                        </p>
                      )}
                      <GoogleSignInButton
                        onSuccess={handleGoogleSuccess}
                        onError={(msg) => setError(msg)}
                        label="CONTINUE WITH GOOGLE"
                      />
                    </>
                  )}
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-rule" />
                  <span className="mx-3 font-mono text-[10px] uppercase tracking-widest text-muted">
                    Or Email + Team ID
                  </span>
                  <div className="flex-grow border-t border-rule" />
                </div>

                <form onSubmit={handleManualSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="cert-email"
                      className="block font-mono text-xs uppercase tracking-wider text-muted mb-1.5"
                    >
                      Registered Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted absolute left-3 top-3" />
                      <input
                        id="cert-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="participant@college.edu"
                        className="w-full pl-9 pr-3 py-2.5 bg-[#0A0B0F] border border-rule text-sm text-offwhite font-mono focus:outline-none focus:border-signal"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cert-team-id"
                      className="block font-mono text-xs uppercase tracking-wider text-muted mb-1.5"
                    >
                      Team ID
                    </label>
                    <input
                      id="cert-team-id"
                      type="text"
                      required
                      value={teamCode}
                      onChange={(e) => setTeamCode(e.target.value.toUpperCase())}
                      placeholder="HACKX-001"
                      className="w-full px-3 py-2.5 bg-[#0A0B0F] border border-rule text-sm text-offwhite font-mono uppercase focus:outline-none focus:border-signal"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        Find My Certificate
                      </>
                    )}
                  </button>
                </form>

                <div className="pt-3 border-t border-rule">
                  <button
                    type="button"
                    onClick={loadSampleCertificate}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 border border-rule bg-[#0A0B0F] text-offwhite hover:border-signal font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-signal" />
                    <span>Preview Sample Certificate</span>
                  </button>
                </div>

                {error && (
                  <div className="p-3.5 border border-red-500/40 bg-red-500/10 font-mono text-xs text-red-300">
                    {error}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Preview & Download */}
            <div className="lg:col-span-7 space-y-4">
              {result ? (
                <div className="border border-rule bg-[#12141C] p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-rule">
                    <div>
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isSampleMode
                            ? `Sample Preview: ${result.certificate.memberName}`
                            : `Verified for ${result.certificate.memberName}`}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-muted mt-1">
                        {result.certificate.teamName} &middot; {result.certificate.track}
                      </div>
                    </div>
                    {isSampleMode ? (
                      <Link
                        href="/demo"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule font-mono text-[11px] text-offwhite hover:border-signal"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-signal" />
                        <span>Open Organizer Demo</span>
                      </Link>
                    ) : (
                      <Link
                        href={`/verify/${encodeURIComponent(result.certificate.certId)}?token=${encodeURIComponent(
                          extractVerifyToken(result.verifyUrl)
                        )}`}
                        target="_blank"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule font-mono text-[11px] text-offwhite hover:border-signal"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-signal" />
                        <span>Verify Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>

                  <CertificateCanvas
                    config={result.config}
                    participantName={result.certificate.memberName}
                    fieldValues={{
                      college: result.certificate.college,
                      teamName: result.certificate.teamName,
                      track: result.certificate.track,
                      department: result.certificate.department,
                      year: result.certificate.year,
                      certId: result.certificate.certId,
                      teamCode: result.certificate.teamCode,
                    }}
                    verifyUrl={result.verifyUrl}
                    fileBaseName={`${result.certificate.memberName.replace(/[^a-zA-Z0-9]+/g, '_')}_${result.event.slug}`}
                    showDownloads
                    onAfterDownload={handleRecordDownload}
                  />
                </div>
              ) : (
                <div className="border border-rule bg-[#12141C] p-10 sm:p-14 text-center space-y-3">
                  <Award className="w-10 h-10 text-signal mx-auto" />
                  <h2 className="font-grotesk text-xl font-bold text-offwhite">
                    Your Certificate Preview Appears Here
                  </h2>
                  <p className="text-sm text-muted max-w-md mx-auto">
                    Sign in with Google or enter your registered email and Team ID to generate your
                    QR-verified PNG and PDF certificate.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function CertificatePortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-navy flex items-center justify-center font-mono text-xs text-muted">
          Loading certificate portal...
        </div>
      }
    >
      <CertificatePortalContent />
    </Suspense>
  );
}
