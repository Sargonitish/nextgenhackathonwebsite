'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { renderVisualQrToPngDataUrlClient } from '@/lib/visualQr';
import { loadOfflinePass, saveOfflinePass } from '@/lib/offlinePassCache';
import { AlertTriangle } from 'lucide-react';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import type { ReceiptPrinterStage } from '@/components/shared/ReceiptPrinter';
import {
  PaymentStatusView,
  type PaymentViewState,
} from '@/components/register/ticket/PaymentStatusView';
import {
  TicketPassView,
  type TicketTeamData,
} from '@/components/register/ticket/TicketPassView';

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
    user, loading: authLoading, authExpired, login,
    refreshTicket, markAuthExpired, clearAuthExpired,
  } = useStudentAuth();

  const [resolvedToken, setResolvedToken] = useState<string | null>(queryToken);
  const [eventName, setEventName] = useState<string>('HACKX 2026');
  const [team, setTeam] = useState<TicketTeamData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionNeedsSignIn, setSessionNeedsSignIn] = useState(false);
  const [paymentView, setPaymentView] = useState<PaymentViewState | null>(null);
  const [stage, setStage] = useState<ReceiptPrinterStage>('processing');

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const hasPlayedPrintRef = useRef(false);
  const loadedKeyRef = useRef<string | null>(null);

  const clearPrintTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearPrintTimers();
    };
  }, [clearPrintTimers]);

  useEffect(() => {
    if (queryToken) setResolvedToken(queryToken);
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
        ? team.members.map((m) => ({
            name: String(m.name || ''),
            isLeader: Boolean(m.isLeader),
          }))
        : [],
    });
  }, [team, qrDataUrl, eventName, teamId]);

  const schedulePrintAnimation = useCallback((delayMs: number, resetToProcessing: boolean) => {
    clearPrintTimers();
    if (resetToProcessing) setStage('processing');
    timerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setStage('printing');
      completeTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setStage('complete');
      }, 1800);
    }, delayMs);
  }, [clearPrintTimers]);

  const triggerPrintSequence = useCallback(
    () => schedulePrintAnimation(220, true),
    [schedulePrintAnimation]
  );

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
          schedulePrintAnimation(350, false);
        }
      } catch (err) {
        console.error(err);
        if (!silent && isMountedRef.current) {
          const cached = loadOfflinePass();
          if (cached && cached.teamId.toUpperCase() === teamId.toUpperCase()) {
            setEventName(cached.eventName || 'HACKX 2026');
            setTeam({
              teamId: cached.teamId,
              teamName: cached.teamName,
              track: cached.track,
              tableNumber: cached.tableNumber,
              members: cached.members.map((m) => ({
                name: m.name,
                isLeader: m.isLeader,
              })),
            });
            setQrDataUrl(cached.qrDataUrl);
            setPaymentView(null);
            setSessionNeedsSignIn(false);
            setStage('complete');
            setError(null);
            setLoading(false);
            return;
          }
          setError('Network error retrieving registration details');
          setLoading(false);
        }
      }
    },
    [teamId, schedulePrintAnimation]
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

      const applyFallbackPaymentView = () => {
        if (statusParam !== 'pending' && statusParam !== 'rejected') return false;
        setPaymentView((prev) =>
          prev ?? { status: statusParam, amount: amountParam, reason: reasonParam }
        );
        return true;
      };

      if (!silent) setLoading(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user?.token) headers.Authorization = `Bearer ${user.token}`;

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
            setError(`Signed-in account belongs to team ${data.teamId}, not ${teamId}.`);
            setLoading(false);
            return;
          }

          if (data.token) {
            setResolvedToken(data.token);
            refreshTicket().catch(() => {});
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
          if (user) markAuthExpired();
          setSessionNeedsSignIn(true);
          if (applyFallbackPaymentView()) {
            setError(null);
          } else if (!silent) {
            setError(
              'Sign in with your Google account or open your QR pass link to view live status.'
            );
          }
          setLoading(false);
          return;
        }

        if (!applyFallbackPaymentView() && !silent) {
          setError(data.error || 'Missing team identifier or security verification token.');
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        if (!silent && isMountedRef.current) {
          if (!applyFallbackPaymentView()) {
            setError('Network error retrieving registration details');
          }
          setLoading(false);
        }
      }
    },
    [
      teamId, activeToken, user, statusParam, amountParam, reasonParam,
      loadByToken, refreshTicket, markAuthExpired, clearAuthExpired,
    ]
  );

  useEffect(() => {
    if (!authLoading) fetchLiveStatus();
  }, [authLoading, fetchLiveStatus]);

  const shouldPollPending = Boolean(
    !loading && !team && paymentView?.status === 'pending' && !sessionNeedsSignIn
  );

  const { setLiveEnabled, isSyncing, updatedLabel, triggerRefresh } = useLiveRefresh({
    onRefresh: () => fetchLiveStatus({ silent: true }),
    intervalMs: 10_000,
    initialEnabled: shouldPollPending,
  });

  useEffect(() => {
    setLiveEnabled(shouldPollPending);
  }, [shouldPollPending, setLiveEnabled]);

  const handleGoogleSignIn = useCallback(
    async (u: GoogleVerifiedUser) => {
      clearAuthExpired();
      setSessionNeedsSignIn(false);
      await login(u);
    },
    [clearAuthExpired, login]
  );

  const handleAuthExpired = useCallback(() => {
    markAuthExpired();
    setSessionNeedsSignIn(true);
  }, [markAuthExpired]);

  if (!loading && paymentView) {
    return (
      <PaymentStatusView
        teamId={teamId}
        paymentView={paymentView}
        user={user}
        authExpired={authExpired}
        sessionNeedsSignIn={sessionNeedsSignIn}
        isSyncing={isSyncing}
        updatedLabel={updatedLabel}
        onTriggerRefresh={() => triggerRefresh()}
        onGoogleSignIn={handleGoogleSignIn}
        onAuthExpired={handleAuthExpired}
        onPaymentResubmitted={setPaymentView}
      />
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
                onSuccess={handleGoogleSignIn}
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
    <TicketPassView
      teamId={teamId}
      eventName={eventName}
      team={team}
      qrDataUrl={qrDataUrl}
      loading={loading}
      stage={stage}
      onReprint={triggerPrintSequence}
    />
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
