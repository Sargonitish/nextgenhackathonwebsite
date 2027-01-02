'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { renderVisualQrToPngDataUrlClient } from '@/lib/visualQr';
import { loadOfflinePass, saveOfflinePass } from '@/lib/offlinePassCache';
import {
  Copy,
  Download,
  Check,
  CheckCircle2,
  ArrowLeft,
  AlertTriangle,
  RotateCcw,
  Printer,
  Clock,
  Upload,
  RefreshCw,
  Award,
  QrCode,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import {
  ReceiptPrinter,
  type ReceiptPrinterStage,
} from '@/components/shared/ReceiptPrinter';

interface JourneyStepperProps {
  paymentStatus: 'free' | 'pending' | 'verified' | 'rejected';
  hasToken: boolean;
  checkedIn: boolean;
}

function JourneyStepper({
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

function RegisterSuccessContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawTeamId = Array.isArray(params.teamId) ? params.teamId[0] : (params.teamId || '');
  const teamId = (() => {
    try {
      return decodeURIComponent(rawTeamId);
    } catch {
      return rawTeamId;
    }
  })();

  const queryToken = searchParams.get('token');
  const statusParam = searchParams.get('status');
  const amountParam = searchParams.get('amount');
  const reasonParam = searchParams.get('reason');
  const {
    user,
    loading: authLoading,
    authExpired,
    login,
    refreshTicket,
    markAuthExpired,
    clearAuthExpired,
  } = useStudentAuth();

  const [resolvedToken, setResolvedToken] = useState<string | null>(queryToken);
  const [eventName, setEventName] = useState<string>('HACKX 2026');
  const [team, setTeam] = useState<any>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionNeedsSignIn, setSessionNeedsSignIn] = useState(false);
  const [paymentView, setPaymentView] = useState<{
    status: 'pending' | 'rejected';
    amount?: string | null;
    reason?: string | null;
    teamName?: string | null;
  } | null>(null);
  const [resubmitUtr, setResubmitUtr] = useState('');
  const [resubmitScreenshotId, setResubmitScreenshotId] = useState('');
  const [resubmitScreenshotName, setResubmitScreenshotName] = useState('');
  const [uploadingResubmit, setUploadingResubmit] = useState(false);
  const [submittingResubmit, setSubmittingResubmit] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stage, setStage] = useState<ReceiptPrinterStage>('processing');

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const hasPlayedPrintRef = useRef(false);
  const loadedKeyRef = useRef<string | null>(null);

  const clearPrintTimers = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearPrintTimers();
    };
  }, []);

  useEffect(() => {
    if (queryToken) {
      setResolvedToken(queryToken);
    }
  }, [queryToken]);

  const activeToken = queryToken || resolvedToken;

  useEffect(() => {
    hasPlayedPrintRef.current = false;
    loadedKeyRef.current = null;
  }, [teamId, activeToken]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && activeToken) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [activeToken]);

  useEffect(() => {
    if (!team || !qrDataUrl) return;
    const resolvedId = String(team.teamId || teamId || '').trim();
    if (!resolvedId) return;

    const existing = loadOfflinePass();
    const preservedTable =
      existing && existing.teamId.toUpperCase() === resolvedId.toUpperCase()
        ? existing.tableNumber
        : null;

    saveOfflinePass({
      eventName: eventName || 'HACKX 2026',
      teamId: resolvedId,
      teamName: String(team.teamName || ''),
      track: String(team.track || ''),
      tableNumber:
        typeof team.tableNumber === 'string' && team.tableNumber.trim()
          ? team.tableNumber.trim()
          : preservedTable,
      qrDataUrl,
      members: Array.isArray(team.members)
        ? team.members.map((m: { name?: string; isLeader?: boolean }) => ({
            name: String(m.name || ''),
            isLeader: Boolean(m.isLeader),
          }))
        : [],
    });
  }, [team, qrDataUrl, eventName, teamId]);

  const triggerPrintSequence = useCallback(() => {
    clearPrintTimers();
    setStage('processing');
    timerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setStage('printing');
      completeTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setStage('complete');
      }, 1800);
    }, 220);
  }, []);

  const loadByToken = useCallback(
    async (tokenToUse: string, silent = false) => {
      if (!teamId) return;
      const lookupKey = `${teamId}:${tokenToUse}`;
      const alreadyLoaded = loadedKeyRef.current === lookupKey;
      if (!silent && !alreadyLoaded) setLoading(true);
      try {
        const res = await fetch(
          `/api/public/team-lookup?teamId=${encodeURIComponent(teamId)}&token=${encodeURIComponent(tokenToUse)}`,
          { credentials: 'include' }
        );
        const data = await res.json();

        if (!isMountedRef.current) return;

        if (!res.ok) {
          if (
            res.status === 403 &&
            (data.paymentStatus === 'pending' || data.paymentStatus === 'rejected')
          ) {
            setTeam(null);
            setQrDataUrl('');
            setPaymentView({
              status: data.paymentStatus,
              amount: data.paymentAmount !== undefined ? String(data.paymentAmount) : null,
              reason: data.paymentRejectionReason || null,
            });
            setError(null);
            setLoading(false);
            return;
          }
          setError(data.error || 'Failed to verify team registration');
          setLoading(false);
          return;
        }

        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
        const checkinUrl = `${siteUrl}/checkin?team=${encodeURIComponent(teamId)}&token=${encodeURIComponent(tokenToUse)}`;
        const qrUrl = await renderVisualQrToPngDataUrlClient({
          data: checkinUrl,
          design: data.qrDesign,
          eventLogoUrl: data.eventLogoUrl,
          size: 360,
        });

        if (!isMountedRef.current) return;

        if (data.eventName) {
          setEventName(data.eventName);
        }
        loadedKeyRef.current = lookupKey;
        setPaymentView(null);
        setError(null);
        setSessionNeedsSignIn(false);
        setTeam(data.team);
        setQrDataUrl(qrUrl);
        setLoading(false);

        if (!hasPlayedPrintRef.current) {
          hasPlayedPrintRef.current = true;
          clearPrintTimers();
          timerRef.current = setTimeout(() => {
            if (!isMountedRef.current) return;
            setStage('printing');
            completeTimerRef.current = setTimeout(() => {
              if (isMountedRef.current) setStage('complete');
            }, 1800);
          }, 350);
        }
      } catch (err) {
        console.error(err);
        if (!silent && isMountedRef.current) {
          setError('Network error retrieving registration details');
          setLoading(false);
        }
      }
    },
    [teamId]
  );

  const fetchLiveStatus = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (!teamId) {
        if (isMountedRef.current) {
          setError('Missing team identifier.');
          setLoading(false);
        }
        return;
      }

      if (activeToken) {
        await loadByToken(activeToken, silent);
        return;
      }

      if (!silent) setLoading(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user?.token) {
          headers.Authorization = `Bearer ${user.token}`;
        }

        const res = await fetch('/api/public/find-registration', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(user?.token ? { googleToken: user.token } : {}),
        });
        const data = await res.json().catch(() => ({}));

        if (!isMountedRef.current) return;

        if (res.ok && data.teamId) {
          clearAuthExpired();
          setSessionNeedsSignIn(false);

          if (data.teamId.toUpperCase() !== teamId.toUpperCase()) {
            setError(
              `Signed-in account belongs to team ${data.teamId}, not ${teamId}.`
            );
            setLoading(false);
            return;
          }

          if (data.token) {
            setResolvedToken(data.token);
            refreshTicket().catch(() => {});
            await loadByToken(data.token, silent);
            return;
          }

          const liveStatus: 'pending' | 'rejected' =
            data.paymentStatus === 'rejected' ? 'rejected' : 'pending';
          setPaymentView({
            status: liveStatus,
            amount:
              data.paymentAmount !== undefined && data.paymentAmount !== null
                ? String(data.paymentAmount)
                : amountParam,
            reason: data.paymentRejectionReason || null,
            teamName: data.teamName || null,
          });
          setError(null);
          setLoading(false);
          return;
        }

        if (res.status === 401) {
          if (user) {
            markAuthExpired();
          }
          setSessionNeedsSignIn(true);
          if (statusParam === 'pending' || statusParam === 'rejected') {
            setPaymentView((prev) =>
              prev ?? {
                status: statusParam,
                amount: amountParam,
                reason: reasonParam,
              }
            );
            setError(null);
          } else if (!silent) {
            setError(
              'Sign in with your Google account or open your QR pass link to view live status.'
            );
          }
          setLoading(false);
          return;
        }

        if (statusParam === 'pending' || statusParam === 'rejected') {
          setPaymentView((prev) =>
            prev ?? {
              status: statusParam,
              amount: amountParam,
              reason: reasonParam,
            }
          );
        } else if (!silent) {
          setError(data.error || 'Missing team identifier or security verification token.');
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        if (!silent && isMountedRef.current) {
          if (statusParam === 'pending' || statusParam === 'rejected') {
            setPaymentView((prev) =>
              prev ?? {
                status: statusParam,
                amount: amountParam,
                reason: reasonParam,
              }
            );
          } else {
            setError('Network error retrieving registration details');
          }
          setLoading(false);
        }
      }
    },
    [
      teamId,
      activeToken,
      user,
      statusParam,
      amountParam,
      reasonParam,
      loadByToken,
      refreshTicket,
      markAuthExpired,
      clearAuthExpired,
    ]
  );

  useEffect(() => {
    if (!authLoading) {
      fetchLiveStatus();
    }
  }, [authLoading, fetchLiveStatus]);

  const shouldPollPending = Boolean(
    !loading &&
      !team &&
      paymentView?.status === 'pending' &&
      !sessionNeedsSignIn
  );

  const {
    setLiveEnabled,
    isSyncing,
    updatedLabel,
    triggerRefresh,
  } = useLiveRefresh({
    onRefresh: () => fetchLiveStatus({ silent: true }),
    intervalMs: 10_000,
    initialEnabled: shouldPollPending,
  });

  useEffect(() => {
    setLiveEnabled(shouldPollPending);
  }, [shouldPollPending, setLiveEnabled]);

  const copyTeamId = async () => {
    try {
      await navigator.clipboard.writeText(teamId);
      setCopied(true);
      toast.success('Team ID copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy Team ID');
    }
  };

  const downloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR-${encodeURIComponent(teamId)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('QR Code downloaded as PNG');
  };

  const handleResubmitScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      toast.error('Please sign in with Google first.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error('Payment screenshot must be 3 MB or smaller.');
      return;
    }
    setUploadingResubmit(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (user.token) {
        formData.append('googleToken', user.token);
      }
      const headers: Record<string, string> = {};
      if (user.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }
      const res = await fetch('/api/public/upload-payment', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          markAuthExpired();
          setSessionNeedsSignIn(true);
        }
        toast.error(data.error || 'Failed to upload screenshot');
        return;
      }
      setResubmitScreenshotId(data.publicId);
      setResubmitScreenshotName(file.name);
      toast.success('Screenshot uploaded');
    } catch {
      toast.error('Network error uploading screenshot');
    } finally {
      setUploadingResubmit(false);
    }
  };

  const handleResubmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in with the team leader Google account.');
      return;
    }
    const cleanUtr = resubmitUtr.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,24}$/.test(cleanUtr)) {
      toast.error('Enter a valid 8 to 24 character alphanumeric UTR.');
      return;
    }
    if (!resubmitScreenshotId) {
      toast.error('Please upload your payment screenshot.');
      return;
    }
    setSubmittingResubmit(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }
      const res = await fetch('/api/public/resubmit-payment', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          teamId,
          ...(user.token ? { googleToken: user.token } : {}),
          paymentRef: cleanUtr,
          paymentScreenshotId: resubmitScreenshotId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          markAuthExpired();
          setSessionNeedsSignIn(true);
        }
        toast.error(data.error || 'Failed to resubmit payment');
        return;
      }
      toast.success('Payment resubmitted. Verification is now pending.');
      setPaymentView({
        status: 'pending',
        amount:
          data.paymentAmount !== undefined
            ? String(data.paymentAmount)
            : paymentView?.amount || null,
        reason: null,
        teamName: paymentView?.teamName || null,
      });
    } catch {
      toast.error('Network error resubmitting payment');
    } finally {
      setSubmittingResubmit(false);
    }
  };

  if (!loading && paymentView) {
    const isRejected = paymentView.status === 'rejected';
    const needsGoogleReauth = !user || authExpired || sessionNeedsSignIn;

    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-navy bg-[linear-gradient(to_right,rgba(242,239,230,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(242,239,230,0.06)_1px,transparent_1px)] bg-[size:48px_48px] text-offwhite font-mono text-xs">
        <div className="max-w-xl w-full p-6 sm:p-8 border border-line bg-[#0c223f] shadow-hard space-y-5">
          <div className="text-center space-y-2">
            {isRejected ? (
              <AlertTriangle className="w-10 h-10 mx-auto text-red-400" aria-hidden="true" />
            ) : (
              <Clock className="w-10 h-10 mx-auto text-yellow" aria-hidden="true" />
            )}
            <div className="text-[11px] uppercase tracking-widest text-yellow">
              TEAM ID: {teamId}
              {paymentView.teamName ? ` (${paymentView.teamName})` : ''}
            </div>
            <h1 className="font-display text-xl font-black uppercase text-offwhite">
              {isRejected ? 'Payment Verification Rejected' : 'Payment Verification Pending'}
            </h1>
            {paymentView.amount && (
              <div className="text-xs text-offwhite/80 font-bold">
                Payable Amount: INR {paymentView.amount}
              </div>
            )}
          </div>

          <JourneyStepper
            paymentStatus={paymentView.status}
            hasToken={false}
            checkedIn={false}
          />

          {isRejected ? (
            <div className="space-y-4">
              {paymentView.reason && (
                <div className="p-3 border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
                  Reason: {paymentView.reason}
                </div>
              )}
              <p className="text-offwhite/75 leading-relaxed">
                Sign in with your team leader Google account to submit a corrected UTR and payment screenshot without registering again.
              </p>

              {needsGoogleReauth ? (
                <div className="pt-1 space-y-2">
                  {authExpired && (
                    <p className="text-[11px] text-amber-300">
                      Your Google session expired. Sign in again to resubmit payment details.
                    </p>
                  )}
                  <GoogleSignInButton
                    label="SIGN IN WITH GOOGLE TO RESUBMIT"
                    onSuccess={async (u) => {
                      clearAuthExpired();
                      setSessionNeedsSignIn(false);
                      await login(u);
                    }}
                  />
                </div>
              ) : (
                <form onSubmit={handleResubmitSubmit} className="space-y-4 pt-2 border-t border-line">
                  <div className="text-[11px] text-green-400">
                    Signed in as {user.email}
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase text-offwhite/70 mb-1">
                      New UTR / Transaction Reference *
                    </label>
                    <input
                      type="text"
                      value={resubmitUtr}
                      onChange={(e) => setResubmitUtr(e.target.value.toUpperCase())}
                      placeholder="e.g. 412345678901"
                      maxLength={24}
                      className="w-full px-3 py-2 bg-navy border border-line text-offwhite font-mono uppercase focus:outline-none focus:border-yellow"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase text-offwhite/70 mb-1">
                      New Payment Screenshot (JPG/PNG/WebP, max 3 MB) *
                    </label>
                    <label className="flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-line bg-navy/60 hover:border-yellow cursor-pointer text-xs">
                      {uploadingResubmit ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-yellow" aria-hidden="true" />
                          <span>UPLOADING...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-yellow" aria-hidden="true" />
                          <span>
                            {resubmitScreenshotId
                              ? `UPLOADED: ${resubmitScreenshotName}`
                              : 'CHOOSE SCREENSHOT'}
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleResubmitScreenshotUpload}
                        disabled={uploadingResubmit}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingResubmit || uploadingResubmit}
                    className="w-full py-3 bg-yellow text-navy font-bold uppercase tracking-wider border border-yellow shadow-hard hover:opacity-95 disabled:opacity-50"
                  >
                    {submittingResubmit ? 'RESUBMITTING...' : 'RESUBMIT PAYMENT DETAILS'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-offwhite/75 text-center leading-relaxed">
                Your registration is saved. Once our organizing team verifies your UPI payment, your official QR entry pass unlocks here automatically and is emailed to you.
              </p>

              {sessionNeedsSignIn ? (
                <div className="p-4 border border-line bg-navy/60 space-y-2.5">
                  <p className="text-[11px] text-amber-300">
                    Sign in with Google to auto-unlock your QR pass live when approved.
                  </p>
                  <GoogleSignInButton
                    label="SIGN IN TO WATCH LIVE STATUS"
                    onSuccess={async (u) => {
                      clearAuthExpired();
                      setSessionNeedsSignIn(false);
                      await login(u);
                    }}
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 border border-line bg-navy/60 text-[11px]">
                  <span className="inline-flex items-center gap-2 text-offwhite/75">
                    <span className="w-2 h-2 rounded-full bg-yellow animate-pulse" aria-hidden="true" />
                    <span>Auto-checking every 10s ({updatedLabel})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => triggerRefresh()}
                    disabled={isSyncing}
                    className="px-2.5 py-1 border border-line bg-[#0c223f] text-yellow hover:border-yellow uppercase font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isSyncing ? 'Checking...' : 'Check Now'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2 border-t border-line">
            <Link
              href="/me"
              className="py-2 px-4 border border-line text-offwhite hover:text-yellow transition-colors uppercase"
            >
              Participant Hub
            </Link>
            <Link
              href="/find-registration"
              className="py-2 px-4 border border-line text-offwhite hover:text-yellow transition-colors uppercase"
            >
              Find Pass
            </Link>
            <Link
              href="/"
              className="py-2 px-4 bg-yellow text-navy font-bold uppercase tracking-wider"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!loading && (error || !team)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-navy bg-[linear-gradient(to_right,rgba(242,239,230,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(242,239,230,0.06)_1px,transparent_1px)] bg-[size:48px_48px] text-offwhite font-mono text-xs">
        <div className="max-w-md w-full p-8 border border-line bg-[#0c223f] text-center shadow-hard space-y-4">
          <AlertTriangle className="w-10 h-10 mx-auto text-yellow" aria-hidden="true" />
          <h1 className="font-display text-lg font-black uppercase text-offwhite">
            Access Unauthorized
          </h1>
          <p className="text-offwhite/70 leading-relaxed">{error}</p>
          {sessionNeedsSignIn && (
            <div className="pt-1 flex justify-center">
              <GoogleSignInButton
                label="SIGN IN WITH GOOGLE"
                onSuccess={async (u) => {
                  clearAuthExpired();
                  setSessionNeedsSignIn(false);
                  await login(u);
                }}
              />
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/find-registration"
              className="inline-block py-2.5 px-5 bg-yellow text-navy font-bold uppercase tracking-wider border border-yellow shadow-[3px_3px_0_rgba(242,239,230,0.3)]"
            >
              Recover Your Team Pass
            </Link>
            <Link
              href="/me"
              className="inline-block py-2.5 px-4 border border-line text-offwhite hover:text-yellow uppercase tracking-wider"
            >
              Participant Hub
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-navy bg-[linear-gradient(to_right,rgba(242,239,230,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(242,239,230,0.06)_1px,transparent_1px)] bg-[size:48px_48px] text-offwhite py-8 sm:py-12 px-4 font-mono text-xs">
      <div className="max-w-2xl mx-auto flex flex-col items-center space-y-6">
        {/* Top Bar */}
        <div className="w-full flex items-center justify-between print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-offwhite/60 hover:text-yellow transition-colors uppercase tracking-wider text-[11px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <div className="flex items-center gap-3">
            {!loading && team && (
              <button
                type="button"
                onClick={triggerPrintSequence}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-line text-offwhite/60 hover:text-yellow hover:border-yellow/50 transition-colors uppercase text-[10px]"
                title="Replay receipt feed animation"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reprint</span>
              </button>
            )}
            <span className="hidden sm:inline text-[10px] text-offwhite/40 uppercase tracking-widest">
              [ ENTRY PASS TERMINAL ]
            </span>
          </div>
        </div>

        {/* Lifecycle Stepper */}
        {!loading && team && (
          <div className="w-full print:hidden">
            <JourneyStepper
              paymentStatus={team.paymentStatus === 'verified' ? 'verified' : 'free'}
              hasToken={true}
              checkedIn={Boolean(team.checkedIn)}
            />
          </div>
        )}

        {/* Interactive Thermal Receipt Printer */}
        <ReceiptPrinter.Root stage={stage} feedMotion="stepped">
          <ReceiptPrinter.Machine className="print:hidden">
            <ReceiptPrinter.Header>
              <div className="flex items-center gap-2 text-[10px] tracking-widest text-offwhite/60 uppercase">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    stage === 'complete'
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-yellow animate-pulse shadow-[0_0_8px_#FFD23F]'
                  }`}
                />
                <span>PASS-PRINTER {'//'} MK-II</span>
              </div>
              <span className="text-[10px] text-offwhite/40 uppercase tracking-wider">
                {team?.checkedIn ? '[CHECKED-IN]' : '[VERIFIED]'}
              </span>
            </ReceiptPrinter.Header>

            <ReceiptPrinter.Screen>
              <ReceiptPrinter.Status>
                {stage === 'processing' && 'Generating cryptographic pass...'}
                {stage === 'printing' && `Printing pass: ${team?.teamId || teamId}`}
                {stage === 'complete' && `Pass ready: ${team?.teamId || teamId}`}
              </ReceiptPrinter.Status>
            </ReceiptPrinter.Screen>
          </ReceiptPrinter.Machine>

          {/* Emerging Serrated Receipt Pass */}
          <ReceiptPrinter.Output>
            {team && (
              <ReceiptPrinter.Paper>
                {/* Receipt Title Stamp */}
                <div className="text-center space-y-1">
                  <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#141923]">
                    {eventName.toUpperCase()} {'//'} OFFICIAL ENTRY PASS
                  </div>
                  <div className="text-[10px] text-[#141923]/60 uppercase">
                    DESK CHECK-IN AUTHORIZATION SLIP
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-3.5 border-t border-dashed border-[#141923]/35" />

                {/* Team Metadata & Prominent Team ID */}
                <div className="text-center space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wide">
                    TEAM: {team.teamName}
                  </div>
                  <div className="text-[11px] text-[#141923]/75 uppercase">
                    TRACK: {team.track}
                  </div>
                  <div className="pt-1.5 text-2xl sm:text-[26px] font-black tracking-[0.08em] text-[#0B1F3A]">
                    {team.teamId}
                  </div>
                </div>

                {/* Scannable QR Code */}
                <div className="my-4 flex justify-center">
                  <div className="p-2 border border-[#141923]/20 bg-[#F5F2E9]">
                    {qrDataUrl && (
                      <Image
                        src={qrDataUrl}
                        alt={`QR code for ${team.teamId}`}
                        width={200}
                        height={200}
                        className="block"
                        unoptimized
                      />
                    )}
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-3.5 border-t border-dashed border-[#141923]/35" />

                {/* Member Roster */}
                <div className="space-y-2 text-left">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#141923]/80">
                    <span>REGISTERED ROSTER ({team.members?.length || 0})</span>
                    <span>YEAR / REG</span>
                  </div>

                  <div className="space-y-2">
                    {team.members?.map((m: any, idx: number) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 text-[11px] leading-snug"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#141923] truncate">
                            {String(idx + 1).padStart(2, '0')}. {m.name}{' '}
                            {m.isLeader && (
                              <span className="ml-1 inline-block px-1 py-0.2 bg-[#141923] text-[#F5F2E9] text-[9px] font-bold tracking-wider">
                                LEADER
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#141923]/70 truncate">
                            {m.college} / {m.department}
                          </div>
                        </div>
                        <div className="text-right shrink-0 text-[10px] text-[#141923]/80">
                          <div>Yr {m.year}</div>
                          {m.registerNumber && (
                            <div className="font-bold">{m.registerNumber}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="my-4 border-t border-dashed border-[#141923]/35" />

                {/* Checksum Footer */}
                <div className="text-center space-y-2">
                  <div className="text-[10px] font-bold tracking-[0.12em] uppercase text-[#141923]/85">
                    TOKEN VERIFIED {'//'} SCAN AT DESK
                  </div>
                  <p className="text-[9px] text-[#141923]/60 leading-tight">
                    Present this QR badge and college ID card during check-in.
                  </p>
                  {/* Simulated thermal barcode footer */}
                  <div
                    aria-hidden="true"
                    className="mx-auto mt-2 flex h-5 w-44 items-stretch justify-center gap-[2px] opacity-80"
                  >
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2].map(
                      (w, i) => (
                        <span
                          key={i}
                          className="bg-[#141923]"
                          style={{ width: `${w * 2}px` }}
                        />
                      )
                    )}
                  </div>
                </div>
              </ReceiptPrinter.Paper>
            )}
          </ReceiptPrinter.Output>
        </ReceiptPrinter.Root>

        {/* Action Controls Dock */}
        {!loading && team && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 print:hidden">
            <button
              type="button"
              onClick={downloadQr}
              className="px-5 py-2.5 bg-yellow text-navy font-mono text-xs font-bold uppercase tracking-wider border border-yellow shadow-[3px_3px_0_rgba(242,239,230,0.3)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_rgba(242,239,230,0.3)] transition-all flex items-center gap-2"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>DOWNLOAD QR BADGE (PNG)</span>
            </button>

            <button
              type="button"
              onClick={copyTeamId}
              className="px-5 py-2.5 border border-line bg-[#0c223f] hover:border-yellow text-offwhite font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-yellow" aria-hidden="true" />
              )}
              <span>{copied ? 'COPIED TEAM ID' : 'COPY TEAM ID'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 border border-line bg-navy hover:border-yellow text-offwhite/80 hover:text-yellow font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
              title="Print physical pass copy"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">PRINT</span>
            </button>

            <Link
              href="/me"
              className="px-4 py-2.5 border border-line bg-[#0c223f] hover:border-yellow text-offwhite font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2"
            >
              <span>PARTICIPANT HUB</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RegisterSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-navy flex items-center justify-center text-yellow font-mono text-xs">
          Initializing receipt pass terminal...
        </div>
      }
    >
      <RegisterSuccessContent />
    </Suspense>
  );
}
