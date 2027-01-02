'use client';

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  HandHelping,
  Home,
  Loader2,
  LogOut,
  Maximize2,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Ticket,
  Trophy,
  UserCheck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { HELP_CATEGORY_LABELS } from '@/lib/venueOps';
import { renderVisualQrToPngDataUrlClient } from '@/lib/visualQr';
import {
  clearOfflinePass,
  loadOfflinePass,
  saveOfflinePass,
} from '@/lib/offlinePassCache';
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
    tableNumber?: string | null;
    status: string;
    paymentStatus: string;
    paymentAmount: number;
    paymentRejectionReason?: string | null;
    checkedIn: boolean;
    token: string | null;
    isLeader?: boolean;
    canEditRoster?: boolean;
    members: {
      id?: string;
      name: string;
      email: string;
      phone?: string;
      college?: string;
      department?: string;
      year?: string;
      registerNumber?: string;
      isLeader: boolean;
      present: boolean;
    }[];
    checkpoints?: Array<{
      key: string;
      label: string;
      mode: 'per_team' | 'per_member';
      redeemed: boolean;
      redeemedCount: number;
      redeemedAt: string | null;
    }>;
    helpTickets?: Array<{
      id: string;
      category: 'mentorship' | 'technical' | 'logistics' | 'power_wifi';
      tableNumber: string;
      description: string;
      status: 'open' | 'claimed' | 'resolved';
      claimedByName: string | null;
      createdAt: string;
    }>;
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
  const [helpCategory, setHelpCategory] = useState<
    'mentorship' | 'technical' | 'power_wifi' | 'logistics'
  >('technical');
  const [helpTable, setHelpTable] = useState('');
  const [helpDesc, setHelpDesc] = useState('');
  const [submittingHelp, setSubmittingHelp] = useState(false);
  const [editingRoster, setEditingRoster] = useState(false);
  const [savingRoster, setSavingRoster] = useState(false);
  const [deskModalOpen, setDeskModalOpen] = useState(false);
  const [deskQrDataUrl, setDeskQrDataUrl] = useState('');
  const [deskQrLoading, setDeskQrLoading] = useState(false);
  const [deskQrError, setDeskQrError] = useState<string | null>(null);
  const [rosterDraft, setRosterDraft] = useState<
    Array<{
      id?: string;
      name: string;
      email: string;
      phone: string;
      college: string;
      department: string;
      year: string;
      registerNumber: string;
      isLeader: boolean;
    }>
  >([]);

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
        if (json?.registration?.tableNumber) {
          setHelpTable((prev) => prev || json.registration.tableNumber);
        }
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

  useEffect(() => {
    if (!deskModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDeskModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deskModalOpen]);

  const openDeskModal = useCallback(async () => {
    const reg = data?.registration;
    if (!reg || !reg.token) return;
    const isApprovedOrFree =
      reg.paymentStatus === 'verified' || reg.paymentStatus === 'free';
    if (!isApprovedOrFree) return;

    setDeskModalOpen(true);
    setDeskQrError(null);

    const cached = loadOfflinePass();
    const hasMatchingCache = Boolean(
      cached && cached.teamId.toUpperCase() === reg.teamId.toUpperCase()
    );
    if (hasMatchingCache && cached) {
      setDeskQrDataUrl(cached.qrDataUrl);
    }

    setDeskQrLoading(!hasMatchingCache);
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const checkinUrl = `${siteUrl}/checkin?team=${encodeURIComponent(reg.teamId)}&token=${encodeURIComponent(reg.token)}`;
      const qrUrl = await renderVisualQrToPngDataUrlClient({
        data: checkinUrl,
        design: {
          enabled: true,
          preset: 'clean_minimal',
          dotStyle: 'rounded',
          eyeStyle: 'rounded',
          fgColor: '#0A0B0F',
          bgColor: '#FFFFFF',
          eyeColor: '#0A0B0F',
          useGradient: false,
          centerMode: 'monogram',
          monogramText: 'HX',
          frameStyle: 'badge_bottom',
          frameLabel: 'SCAN AT DESK',
        },
        size: 420,
        scale: 2,
      });

      setDeskQrDataUrl(qrUrl);
      saveOfflinePass({
        eventName: data.activeEvent?.name || 'HACKX 2026',
        teamId: reg.teamId,
        teamName: reg.teamName,
        track: reg.track,
        tableNumber: reg.tableNumber ?? null,
        qrDataUrl: qrUrl,
        members: reg.members.map((m) => ({
          name: m.name,
          isLeader: Boolean(m.isLeader),
        })),
      });
    } catch {
      if (!hasMatchingCache) {
        setDeskQrError('Unable to generate QR pass. Please open your full ticket pass.');
      }
    } finally {
      setDeskQrLoading(false);
    }
  }, [data]);

  const handleGoogleSuccess = async (gUser: GoogleVerifiedUser) => {
    setSessionExpired(false);
    clearAuthExpired();
    await login(gUser);
    await loadDashboard(gUser.token);
  };

  const handleSubmitHelpTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingHelp(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch('/api/public/help-ticket', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          category: helpCategory,
          tableNumber: helpTable.trim(),
          description: helpDesc.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to submit help request');
        return;
      }
      toast.success(json.message || 'Help request added to queue!');
      setHelpDesc('');
      await loadDashboard(user?.token, true);
    } catch {
      toast.error('Network error while submitting help request');
    } finally {
      setSubmittingHelp(false);
    }
  };

  const openRosterEditor = () => {
    if (!data?.registration) return;
    const sortedMembers = [...data.registration.members].sort(
      (a, b) => Number(Boolean(b.isLeader)) - Number(Boolean(a.isLeader))
    );
    setRosterDraft(
      sortedMembers.map((m) => ({
        id: m.id,
        name: m.name || '',
        email: m.email || '',
        phone: m.phone || '',
        college: m.college || '',
        department: m.department || '',
        year: m.year || '3',
        registerNumber: m.registerNumber || '',
        isLeader: m.isLeader,
      }))
    );
    setEditingRoster(true);
  };

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRoster(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch('/api/public/me/team', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          members: rosterDraft.map((m) => ({
            id: m.id,
            name: m.name.trim(),
            email: m.email.trim().toLowerCase(),
            phone: m.phone.trim(),
            college: m.college.trim(),
            department: m.department.trim(),
            year: m.year.trim() || '3',
            registerNumber: m.registerNumber.trim(),
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to update roster');
        return;
      }
      toast.success('Team roster updated.');
      setEditingRoster(false);
      await loadDashboard(user?.token, true);
    } catch {
      toast.error('Network error while saving roster');
    } finally {
      setSavingRoster(false);
    }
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
              href="/find-team"
              className="min-h-[40px] px-3.5 border border-rule bg-[#12141C] text-offwhite/85 hover:border-signal font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
            >
              Find Teammates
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
                  clearOfflinePass();
                  await logout();
                  setData(null);
                  setDeskQrDataUrl('');
                  setDeskModalOpen(false);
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
                      {data.registration.tableNumber && (
                        <p className="font-mono text-[11px] text-signal mt-0.5">
                          Table: {data.registration.tableNumber}
                        </p>
                      )}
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
                    <div className="border border-rule bg-[#0A0B0F] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-[10px] uppercase text-offwhite/50 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          Team Roster ({data.registration.members.length})
                        </p>
                        {data.registration.canEditRoster && !editingRoster && (
                          <button
                            type="button"
                            onClick={openRosterEditor}
                            className="px-2.5 py-1 border border-signal/50 bg-signal/10 text-signal hover:bg-signal hover:text-[#0A0B0F] font-mono text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            Edit Roster
                          </button>
                        )}
                      </div>

                      {editingRoster ? (
                        <form onSubmit={handleSaveRoster} className="space-y-3 font-mono text-xs">
                          <p className="text-[11px] text-offwhite/65">
                            Update teammate names, emails, or college details before check-in. The team leader email stays locked to your Google account.
                          </p>
                          <div className="space-y-3">
                            {rosterDraft.map((m, idx) => (
                              <div
                                key={m.id || idx}
                                className="border border-rule/80 bg-[#12141C] p-3 space-y-2"
                              >
                                <p className="text-[10px] uppercase text-signal font-bold">
                                  Member {idx + 1} {m.isLeader ? '(Team Leader)' : ''}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    required
                                    value={m.name}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                                      );
                                    }}
                                    placeholder="Full Name"
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                                  />
                                  <input
                                    type="email"
                                    required
                                    disabled={m.isLeader}
                                    value={m.email}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, email: val } : item))
                                      );
                                    }}
                                    placeholder="Email Address"
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite disabled:opacity-50"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={m.phone}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, phone: val } : item))
                                      );
                                    }}
                                    placeholder="Phone"
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={m.college}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, college: val } : item))
                                      );
                                    }}
                                    placeholder="College"
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={m.department}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, department: val } : item))
                                      );
                                    }}
                                    placeholder="Department"
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                                  />
                                  <input
                                    type="text"
                                    value={m.registerNumber}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setRosterDraft((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, registerNumber: val } : item
                                        )
                                      );
                                    }}
                                    placeholder="Register / Roll No."
                                    className="px-2.5 py-2 bg-[#0A0B0F] border border-rule text-offwhite"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={savingRoster}
                              className="px-4 py-2 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" aria-hidden="true" />
                              {savingRoster ? 'Saving...' : 'Save Roster Changes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRoster(false)}
                              className="px-3.5 py-2 border border-rule text-offwhite/80 uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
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
                      )}
                    </div>
                  )}

                  {data.registration.checkedIn &&
                    Array.isArray(data.registration.checkpoints) &&
                    data.registration.checkpoints.length > 0 && (
                      <div className="border border-rule bg-[#0A0B0F] p-4 space-y-2.5">
                        <p className="font-mono text-[10px] uppercase text-offwhite/50 flex items-center gap-1.5">
                          <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
                          Meal &amp; Kit Passes (Scan Team QR at Desk)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {data.registration.checkpoints.map((cp) => (
                            <div
                              key={cp.key}
                              className={`border px-3 py-2 flex items-center justify-between gap-2 font-mono text-xs ${
                                cp.redeemed
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                                  : 'border-rule/70 bg-[#12141C] text-offwhite/85'
                              }`}
                            >
                              <span className="truncate">{cp.label}</span>
                              <span className="text-[10px] uppercase font-bold shrink-0">
                                {cp.redeemed ? `Collected (${cp.redeemedCount})` : 'Available'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {data.registration.checkedIn && (
                    <div className="border border-rule bg-[#0A0B0F] p-4 space-y-3">
                      <p className="font-mono text-[10px] uppercase text-offwhite/50 flex items-center gap-1.5">
                        <HandHelping className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                        Mentor &amp; Table Help Queue
                      </p>

                      {(() => {
                        const activeTicket = data.registration.helpTickets?.find(
                          (t) => t.status === 'open' || t.status === 'claimed'
                        );
                        if (activeTicket) {
                          return (
                            <div className="border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1 font-mono text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-amber-300 uppercase">
                                  {activeTicket.status === 'claimed'
                                    ? `Claimed by ${activeTicket.claimedByName || 'Organizer'}`
                                    : 'Waiting in Queue'}
                                </span>
                                <span className="text-[10px] text-offwhite/60">
                                  {HELP_CATEGORY_LABELS[activeTicket.category]}
                                </span>
                              </div>
                              <p className="text-offwhite/85">{activeTicket.description}</p>
                            </div>
                          );
                        }

                        return (
                          <form onSubmit={handleSubmitHelpTicket} className="space-y-3 font-mono text-xs">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {(
                                ['technical', 'mentorship', 'power_wifi', 'logistics'] as const
                              ).map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setHelpCategory(cat)}
                                  className={`px-2 py-2 border text-[10px] font-bold uppercase cursor-pointer ${
                                    helpCategory === cat
                                      ? 'border-signal bg-signal text-[#0A0B0F]'
                                      : 'border-rule bg-[#12141C] text-offwhite/75'
                                  }`}
                                >
                                  {cat === 'power_wifi' ? 'Power / Wi-Fi' : cat}
                                </button>
                              ))}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                maxLength={30}
                                value={helpTable}
                                onChange={(e) => setHelpTable(e.target.value)}
                                placeholder="Table / Bay # (e.g. A-12)"
                                className="px-3 py-2 bg-[#12141C] border border-rule text-offwhite"
                              />
                              <input
                                type="text"
                                required
                                minLength={5}
                                maxLength={400}
                                value={helpDesc}
                                onChange={(e) => setHelpDesc(e.target.value)}
                                placeholder="What do you need help with?"
                                className="sm:col-span-2 px-3 py-2 bg-[#12141C] border border-rule text-offwhite"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={submittingHelp}
                              className="px-4 py-2 bg-signal text-[#0A0B0F] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              {submittingHelp ? 'Sending...' : 'Request Help at Table'}
                            </button>
                          </form>
                        );
                      })()}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    {data.registration.token &&
                    (data.registration.paymentStatus === 'verified' ||
                      data.registration.paymentStatus === 'free') ? (
                      <>
                        <button
                          type="button"
                          onClick={openDeskModal}
                          className="min-h-[44px] px-5 bg-white text-[#0A0B0F] border-2 border-white font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:bg-signal hover:border-signal transition-colors cursor-pointer"
                        >
                          <Maximize2 className="w-4 h-4" aria-hidden="true" />
                          Show at Desk
                        </button>
                        <Link
                          href={`/register/success/${encodeURIComponent(data.registration.teamId)}?token=${encodeURIComponent(data.registration.token)}`}
                          className="min-h-[44px] px-5 bg-signal text-[#0A0B0F] font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                        >
                          <QrCode className="w-4 h-4" aria-hidden="true" />
                          Open QR Ticket Pass
                        </Link>
                      </>
                    ) : data.registration.token ? (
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

      {deskModalOpen && data?.registration && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="High-contrast check-in desk QR pass"
          className="fixed inset-0 z-50 bg-white text-[#0A0B0F] flex flex-col items-center justify-between p-5 sm:p-8 overflow-y-auto"
        >
          <div className="w-full max-w-md flex items-center justify-between gap-3 border-b-2 border-[#0A0B0F] pb-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0A0B0F]/70 truncate">
                {data.activeEvent?.name || 'HACKX 2026'}
              </p>
              <p className="font-mono text-xs font-black uppercase tracking-wider text-[#0A0B0F]">
                Desk Check-In Pass
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeskModalOpen(false)}
              className="min-h-[44px] px-3.5 border-2 border-[#0A0B0F] bg-[#0A0B0F] text-white font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Close
            </button>
          </div>

          <div className="w-full max-w-md my-auto py-6 flex flex-col items-center text-center space-y-4">
            <div className="space-y-1">
              <p className="font-mono text-3xl sm:text-4xl font-black tracking-wider text-[#0A0B0F]">
                {data.registration.teamId}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A0B0F]">
                {data.registration.teamName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs font-bold uppercase">
              <span className="px-2.5 py-1 border-2 border-[#0A0B0F] bg-[#F5F2E9] text-[#0A0B0F]">
                Track: {data.registration.track}
              </span>
              <span className="px-2.5 py-1 bg-[#0A0B0F] text-white">
                Table: {data.registration.tableNumber || 'TBA'}
              </span>
            </div>

            <div className="p-3 bg-white border-2 border-[#0A0B0F]">
              {deskQrLoading && !deskQrDataUrl ? (
                <div className="w-64 h-64 sm:w-72 sm:h-72 flex flex-col items-center justify-center gap-2 font-mono text-xs text-[#0A0B0F]/70">
                  <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                  <span>Preparing high-contrast QR...</span>
                </div>
              ) : deskQrDataUrl ? (
                <Image
                  src={deskQrDataUrl}
                  alt={`Desk QR code for ${data.registration.teamId}`}
                  width={288}
                  height={288}
                  className="block w-64 h-64 sm:w-72 sm:h-72 object-contain"
                  unoptimized
                />
              ) : (
                <div className="w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center p-4 font-mono text-xs text-red-700">
                  {deskQrError || 'QR unavailable.'}
                </div>
              )}
            </div>

            <div className="space-y-1 font-mono text-[11px] text-[#0A0B0F]/80">
              <p className="font-bold uppercase tracking-wider">
                Keep screen brightness high for fast scanning
              </p>
              <p>
                Saved on this device for offline access ({data.registration.members.length}{' '}
                {data.registration.members.length === 1 ? 'member' : 'members'})
              </p>
            </div>
          </div>

          <div className="w-full max-w-md pt-2">
            <button
              type="button"
              onClick={() => setDeskModalOpen(false)}
              className="min-h-[48px] w-full border-2 border-[#0A0B0F] bg-[#0A0B0F] text-white font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Done / Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
