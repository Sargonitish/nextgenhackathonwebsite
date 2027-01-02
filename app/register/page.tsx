'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodSafeResolver } from '@/lib/zodResolver';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Lock,
  LogOut,
  QrCode,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { teamRegistrationSchema } from '@/lib/validators';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import { useStudentAuth } from '@/context/StudentAuthContext';
import DynamicButton, {
  type DynamicButtonState,
} from '@/components/shared/DynamicButton';
import AuthGate from '@/components/register/AuthGate';
import Field from '@/components/register/Field';
import MemberCard from '@/components/register/MemberCard';
import PassPreview from '@/components/register/PassPreview';
import PaymentStep from '@/components/register/PaymentStep';
import StepProgress, { type StepItem } from '@/components/register/StepProgress';
import TrackPicker, { type TrackOption } from '@/components/register/TrackPicker';

interface EventConfig {
  name: string;
  tracks: TrackOption[];
  remainingSlots?: number | null;
  trackCounts?: Record<string, number>;
  settings: {
    registrationOpen: boolean;
    registrationDeadline?: string;
    maxTeams?: number;
    minTeamSize: number;
    maxTeamSize: number;
    payment?: {
      isPaid?: boolean;
      amount?: number;
      feeMode?: 'per_team' | 'per_member';
      upiId?: string;
      upiQrUrl?: string;
      instructions?: string;
    };
  };
}

export default function RegisterPage() {
  const router = useRouter();
  const [config, setConfig] = useState<EventConfig | null>(null);
  const [trackCounts, setTrackCounts] = useState<Record<string, number>>({});
  const [remainingSlots, setRemainingSlots] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<DynamicButtonState>('idle');
  const [closedReason, setClosedReason] = useState<string | null>(null);
  const [reauthNeeded, setReauthNeeded] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentScreenshotId, setPaymentScreenshotId] = useState('');
  const [paymentScreenshotName, setPaymentScreenshotName] = useState('');
  const [uploadingPayment, setUploadingPayment] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [upiCopied, setUpiCopied] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [waitlistInvite, setWaitlistInvite] = useState('');
  const [capacityFull, setCapacityFull] = useState(false);

  const {
    user,
    ticket,
    hasRegistration,
    checkingRegistration,
    loading: authLoading,
    authExpired,
    login,
    logout,
    refreshTicket,
    markAuthExpired,
    clearAuthExpired,
  } = useStudentAuth();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    watch,
    trigger,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    mode: 'onTouched',
    resolver: zodSafeResolver(teamRegistrationSchema) as any,
    shouldUnregister: false,
    defaultValues: {
      teamName: '',
      track: '',
      members: [
        {
          name: '',
          email: '',
          phone: '',
          college: '',
          department: '',
          year: '3',
          registerNumber: '',
        },
        {
          name: '',
          email: '',
          phone: '',
          college: '',
          department: '',
          year: '3',
          registerNumber: '',
        },
      ],
      agreeRules: false,
      honeypot: '',
      googleToken: '',
      leaderGoogleId: '',
      isGoogleVerified: false,
      googleAvatar: '',
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'members',
  });

  const watchedTeamName = watch('teamName') || '';
  const watchedTrack = watch('track') || '';
  const rawWatchedMembers = watch('members');
  const watchedMembers = useMemo(() => rawWatchedMembers || [], [rawWatchedMembers]);

  // Restore non-sensitive registration draft from sessionStorage if the browser reloaded
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('hackx_register_draft_v1');
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return;
      let restored = false;
      if (typeof draft.teamName === 'string' && draft.teamName.trim()) {
        setValue('teamName', draft.teamName);
        restored = true;
      }
      if (typeof draft.track === 'string' && draft.track.trim()) {
        setValue('track', draft.track);
        restored = true;
      }
      if (Array.isArray(draft.members) && draft.members.length >= 1) {
        replace(draft.members);
        restored = true;
      }
      if (restored) {
        toast.info('Restored your in-progress registration draft.');
      }
    } catch {
      // Ignore malformed sessionStorage draft
    }
  }, [replace, setValue]);

  // Debounced save of non-sensitive fields (excludes tokens, UTRs, and receipts)
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        const hasAnyInput =
          watchedTeamName.trim().length > 0 ||
          watchedMembers.some(
            (m: any) =>
              Boolean(m?.name?.trim()) ||
              Boolean(m?.college?.trim()) ||
              Boolean(m?.phone?.trim())
          );
        if (!hasAnyInput) return;
        window.sessionStorage.setItem(
          'hackx_register_draft_v1',
          JSON.stringify({
            teamName: watchedTeamName,
            track: watchedTrack,
            members: watchedMembers,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isDirty, watchedTeamName, watchedTrack, watchedMembers]);

  // Sync logged-in Google user into Leader form fields (supports both Better Auth cookie and GSI ID token)
  useEffect(() => {
    if (user) {
      if (user.name) {
        setValue('members.0.name', user.name, { shouldValidate: true });
      }
      if (user.email) {
        setValue('members.0.email', user.email, { shouldValidate: true });
      }
      setValue('googleToken', user.token || '');
      setValue('leaderGoogleId', user.googleId);
      setValue('isGoogleVerified', true);
      setValue('googleAvatar', user.avatar || '');
      setReauthNeeded(false);
    }
  }, [user, setValue]);

  useEffect(() => {
    if (authExpired) {
      setReauthNeeded(true);
    }
  }, [authExpired]);

  // If the signed-in email already has a registered team, send them straight to /me
  const alreadyRegistered = Boolean(user && (hasRegistration || ticket));
  useEffect(() => {
    if (
      !authLoading &&
      !checkingRegistration &&
      alreadyRegistered &&
      !submitting &&
      submitState !== 'success'
    ) {
      router.replace('/me');
    }
  }, [authLoading, checkingRegistration, alreadyRegistered, submitting, submitState, router]);

  useEffect(() => {
    async function loadConfig() {
      try {
        const res = await fetch('/api/public/site', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (!data.event) {
            setClosedReason('No active hackathon is open for registration.');
            setLoading(false);
            return;
          }

          const s = data.event.settings;
          const loadedTrackCounts: Record<string, number> =
            data.trackCounts ?? data.event.trackCounts ?? {};
          const loadedRemainingSlots: number | null =
            data.remainingSlots !== undefined
              ? data.remainingSlots
              : (data.event.remainingSlots ?? null);

          setTrackCounts(loadedTrackCounts);
          setRemainingSlots(loadedRemainingSlots);

          const urlParams = new URLSearchParams(window.location.search);
          const inviteParam = (urlParams.get('invite') || '').trim();
          if (inviteParam) {
            setWaitlistInvite(inviteParam);
          }

          if (!s?.registrationOpen) {
            setClosedReason('Registrations have been closed by the organizing committee.');
          } else if (
            s.registrationDeadline &&
            new Date() > new Date(s.registrationDeadline)
          ) {
            setClosedReason('The registration deadline has passed.');
          } else if (loadedRemainingSlots !== null && loadedRemainingSlots <= 0 && !inviteParam) {
            setCapacityFull(true);
            setClosedReason('Maximum team capacity for this hackathon edition has been reached.');
          }

          setConfig(data.event);

          // Sync initial member rows with event minTeamSize / maxTeamSize
          const minTeamSize = Math.max(1, Number(s?.minTeamSize ?? 2));
          const maxTeamSize = Math.max(minTeamSize, Number(s?.maxTeamSize ?? 4));
          const currentMembers = getValues('members') || [];
          let nextMembers = [...currentMembers];
          if (nextMembers.length < minTeamSize) {
            while (nextMembers.length < minTeamSize) {
              nextMembers.push({
                name: '',
                email: '',
                phone: '',
                college: '',
                department: '',
                year: '3',
                registerNumber: '',
              });
            }
          } else if (nextMembers.length > minTeamSize) {
            while (
              nextMembers.length > minTeamSize &&
              !nextMembers[nextMembers.length - 1]?.name &&
              !nextMembers[nextMembers.length - 1]?.email &&
              !nextMembers[nextMembers.length - 1]?.phone
            ) {
              nextMembers.pop();
            }
            if (nextMembers.length > maxTeamSize) {
              nextMembers = nextMembers.slice(0, maxTeamSize);
            }
          }
          if (nextMembers.length !== currentMembers.length) {
            replace(nextMembers);
          }

          // Pre-select track when navigated from /tracks/[slug], unless full
          const requestedTrack = new URLSearchParams(window.location.search).get(
            'track'
          );
          if (requestedTrack && Array.isArray(data.event.tracks)) {
            const matchedTrack = data.event.tracks.find(
              (t: { title: string; maxTeams?: number; isFull?: boolean }) =>
                t.title.toLowerCase() === requestedTrack.toLowerCase()
            );
            if (matchedTrack) {
              const countEntry = Object.entries(loadedTrackCounts).find(
                ([k]) => k.toLowerCase() === matchedTrack.title.toLowerCase()
              );
              const registeredInTrack = countEntry ? countEntry[1] : 0;
              const isMatchedFull =
                typeof matchedTrack.maxTeams === 'number' && matchedTrack.maxTeams > 0
                  ? registeredInTrack >= matchedTrack.maxTeams
                  : Boolean(matchedTrack.isFull);
              if (isMatchedFull) {
                toast.error(`${matchedTrack.title} is currently full. Choose another track.`);
              } else {
                setValue('track', matchedTrack.title, { shouldValidate: true });
              }
            }
          }
        }
      } catch {
        toast.error('Failed to load event configuration');
      } finally {
        setLoading(false);
      }
    }
    loadConfig();
  }, [setValue, getValues, replace]);

  const handleGatewayGoogleSuccess = async (googleUser: GoogleVerifiedUser) => {
    clearAuthExpired();
    setReauthNeeded(false);
    const existingTicket = await login(googleUser);
    toast.success(`Welcome, ${googleUser.name}`);
    if (existingTicket) {
      toast.info(
        `Active pass located for team: ${existingTicket.teamName || existingTicket.teamId}`
      );
    }
  };

  const handleLogout = async () => {
    await logout();
    try {
      window.sessionStorage.removeItem('hackx_register_draft_v1');
    } catch {
      // Ignore storage access errors
    }
    setValue('members.0.email', '');
    setValue('members.0.name', '');
    setValue('leaderGoogleId', '');
    setValue('isGoogleVerified', false);
    setValue('googleAvatar', '');
    setReauthNeeded(false);
    toast.success('Signed out');
  };

  useEffect(() => {
    if (submitState !== 'error') return;
    const timer = setTimeout(() => setSubmitState('idle'), 2200);
    return () => clearTimeout(timer);
  }, [submitState]);

  const eventName = config?.name || 'HackX 2026';
  const isPaidMode = Boolean(config?.settings?.payment?.isPaid);
  const paymentCfg = config?.settings?.payment;
  const totalSteps = isPaidMode ? 3 : 2;
  const payableAmount = isPaidMode
    ? paymentCfg?.feeMode === 'per_member'
      ? (paymentCfg?.amount || 0) * (fields.length || 1)
      : paymentCfg?.amount || 0
    : 0;
  const upiDeepLink = paymentCfg?.upiId
    ? `upi://pay?pa=${encodeURIComponent(paymentCfg.upiId)}&pn=${encodeURIComponent(
        eventName
      )}&am=${encodeURIComponent(String(payableAmount))}&cu=INR`
    : '';

  const copyUpiId = async () => {
    if (!paymentCfg?.upiId) return;
    try {
      await navigator.clipboard.writeText(paymentCfg.upiId);
      setUpiCopied(true);
      toast.success('UPI ID copied');
      setTimeout(() => setUpiCopied(false), 2000);
    } catch {
      toast.error('Failed to copy UPI ID');
    }
  };

  const getTrackRegisteredCount = (title: string): number => {
    if (typeof trackCounts[title] === 'number') return trackCounts[title];
    const match = Object.entries(trackCounts).find(
      ([k]) => k.toLowerCase() === title.toLowerCase()
    );
    return match ? match[1] : 0;
  };

  const enrichedTracks: TrackOption[] = (config?.tracks || []).map((t) => {
    const registered = getTrackRegisteredCount(t.title);
    const isFull =
      typeof t.maxTeams === 'number' && t.maxTeams > 0
        ? registered >= t.maxTeams
        : Boolean(t.isFull);
    return {
      ...t,
      isFull,
    };
  });

  const handleNextStep = async () => {
    setServerError(null);
    const currentMin = Math.max(1, config?.settings?.minTeamSize ?? 2);
    const currentMax = Math.max(currentMin, config?.settings?.maxTeamSize ?? 4);
    if (step === 1) {
      const ok = await trigger(['teamName', 'track']);
      if (!ok) {
        toast.error('Enter your team name and choose a challenge track.');
        return;
      }
      const chosen = enrichedTracks.find((t) => t.title === watchedTrack);
      if (chosen?.isFull) {
        setError('track', {
          type: 'manual',
          message: 'This track is full. Please select an available track.',
        });
        toast.error('This track is full. Please select another track.');
        return;
      }
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (step === 2 && isPaidMode) {
      const ok = await trigger('members');
      const currentMembers = watch('members') || [];
      if (currentMembers.length < currentMin || currentMembers.length > currentMax) {
        toast.error(`Team size must be between ${currentMin} and ${currentMax} members.`);
        return;
      }
      const seenEmails = new Map<string, number>();
      let hasDupEmail = false;
      currentMembers.forEach((m: any, idx: number) => {
        const em = (m?.email || '').trim().toLowerCase();
        if (!em) return;
        if (seenEmails.has(em)) {
          hasDupEmail = true;
          setError(`members.${idx}.email` as any, {
            type: 'manual',
            message: 'Duplicate email address within team',
          });
        } else {
          seenEmails.set(em, idx);
        }
      });

      if (!ok || hasDupEmail) {
        toast.error(
          hasDupEmail
            ? 'Duplicate email addresses are not allowed within the same team.'
            : 'Fix the highlighted member details before continuing.'
        );
        return;
      }
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePaymentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      setReauthNeeded(true);
      toast.error('Sign in with Google before uploading your payment screenshot.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error('Payment screenshot must be 3 MB or smaller.');
      return;
    }
    setUploadingPayment(true);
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
          setReauthNeeded(true);
          markAuthExpired();
        }
        toast.error(data.error || 'Failed to upload payment screenshot');
        return;
      }
      setPaymentScreenshotId(data.publicId);
      setPaymentScreenshotName(file.name);
      toast.success('Payment screenshot uploaded');
    } catch {
      toast.error('Network error uploading payment screenshot');
    } finally {
      setUploadingPayment(false);
    }
  };

  const flagDuplicateMemberEmails = (membersList: any[]): boolean => {
    const seenEmails = new Map<string, number>();
    let hasDupEmail = false;
    membersList.forEach((m: any, idx: number) => {
      const em = (m?.email || '').trim().toLowerCase();
      if (!em) return;
      if (seenEmails.has(em)) {
        hasDupEmail = true;
        setError(`members.${idx}.email` as any, {
          type: 'manual',
          message: 'Duplicate email address within team',
        });
      } else {
        seenEmails.set(em, idx);
      }
    });
    return hasDupEmail;
  };

  const onInvalid = (formErrors: any) => {
    setSubmitState('error');
    const currentMembers = getValues('members') || [];
    const hasDupEmail = flagDuplicateMemberEmails(currentMembers);

    if (formErrors?.teamName || formErrors?.track) {
      setStep(1);
      toast.error(
        (formErrors.teamName?.message as string) ||
          (formErrors.track?.message as string) ||
          'Enter your team name and choose a challenge track.'
      );
      return;
    }

    if (hasDupEmail) {
      setStep(2);
      toast.error('Duplicate email addresses are not allowed within the same team.');
      return;
    }

    const membersMsg =
      (formErrors?.members?.message as string) ||
      (formErrors?.members?.root?.message as string);
    if (membersMsg) {
      setStep(2);
      toast.error(membersMsg);
      return;
    }

    if (Array.isArray(formErrors?.members) && formErrors.members.some(Boolean)) {
      setStep(2);
      toast.error('Fix the highlighted member details before submitting.');
      return;
    }

    if (formErrors?.agreeRules?.message) {
      toast.error(formErrors.agreeRules.message as string);
      return;
    }

    if (formErrors?.googleToken?.message) {
      setReauthNeeded(true);
      toast.error(formErrors.googleToken.message as string);
      return;
    }

    toast.error('Please fix the highlighted fields before submitting.');
  };

  const onSubmit = async (values: any) => {
    const currentMin = Math.max(1, config?.settings?.minTeamSize ?? 2);
    const currentMax = Math.max(currentMin, config?.settings?.maxTeamSize ?? 4);
    const submittedMembers = Array.isArray(values?.members) ? values.members : [];
    if (submittedMembers.length < currentMin || submittedMembers.length > currentMax) {
      toast.error(`Team size must be between ${currentMin} and ${currentMax} members.`);
      setSubmitState('error');
      return;
    }

    if (flagDuplicateMemberEmails(submittedMembers)) {
      setStep(2);
      toast.error('Duplicate email addresses are not allowed within the same team.');
      setSubmitState('error');
      return;
    }

    const chosenTrack = enrichedTracks.find((t) => t.title === values.track);
    if (chosenTrack?.isFull) {
      setError('track', {
        type: 'manual',
        message: 'This track is full. Please select an available track.',
      });
      setStep(1);
      toast.error('This track is full. Please select another track.');
      setSubmitState('error');
      return;
    }

    if (isPaidMode) {
      const cleanUtr = paymentRef.trim().toUpperCase();
      if (!/^[A-Z0-9]{8,24}$/.test(cleanUtr)) {
        toast.error('Enter a valid 8 to 24 character alphanumeric UTR or transaction ID.');
        setSubmitState('error');
        return;
      }
      if (!paymentScreenshotId) {
        toast.error('Upload your UPI payment screenshot before submitting.');
        setSubmitState('error');
        return;
      }
    }

    setSubmitting(true);
    setSubmitState('loading');
    try {
      const payload = {
        ...values,
        googleToken: user?.token || values.googleToken || undefined,
        leaderGoogleId: user?.googleId || undefined,
        isGoogleVerified: Boolean(user),
        googleAvatar: user?.avatar || undefined,
        ...(isPaidMode
          ? {
              paymentRef: paymentRef.trim().toUpperCase(),
              paymentScreenshotId,
            }
          : {}),
        ...(waitlistInvite ? { waitlistInvite } : {}),
      };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.token) {
        headers.Authorization = `Bearer ${user.token}`;
      }

      const res = await fetch('/api/public/register', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setReauthNeeded(true);
          markAuthExpired();
          toast.error(
            data.error ||
              'Your Google sign-in session expired. Sign in again to submit (your form data is preserved).'
          );
        } else {
          const errMsg: string = data.error || 'Failed to complete registration';
          setServerError(errMsg);
          if (/team name|track/i.test(errMsg)) {
            setStep(1);
            if (/team name/i.test(errMsg)) {
              setError('teamName', { type: 'server', message: errMsg });
            } else if (/track/i.test(errMsg)) {
              setError('track', { type: 'server', message: errMsg });
            }
          } else if (/utr|payment|screenshot|upi/i.test(errMsg) && isPaidMode) {
            setStep(3);
          } else if (
            /member|email|phone|leader|register|college|department|team size/i.test(
              errMsg
            )
          ) {
            setStep(2);
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
          toast.error(errMsg);
        }
        setSubmitState('error');
        setSubmitting(false);
        return;
      }

      await refreshTicket();
      try {
        window.sessionStorage.removeItem('hackx_register_draft_v1');
      } catch {}

      setSubmitState('success');
      if (data.paymentStatus === 'pending' || !data.token) {
        toast.success('Registration submitted. Payment verification is pending.');
        router.push(
          `/register/success/${encodeURIComponent(data.teamId)}?status=pending&amount=${encodeURIComponent(
            String(data.paymentAmount ?? payableAmount)
          )}`
        );
      } else {
        toast.success('Registration complete. Opening your Builder Pass.');
        router.push(
          `/register/success/${encodeURIComponent(data.teamId)}?token=${encodeURIComponent(data.token)}`
        );
      }
    } catch {
      toast.error('Network error during registration');
      setSubmitState('error');
      setSubmitting(false);
    }
  };

  if (
    loading ||
    authLoading ||
    (user &&
      (checkingRegistration ||
        (alreadyRegistered && !submitting && submitState !== 'success')))
  ) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-navy text-offwhite font-inter text-[15px]">
        <div className="inline-flex items-center gap-2.5 text-label-2">
          <RefreshCw className="w-5 h-5 animate-spin text-yellow" aria-hidden="true" />
          <span>
            {alreadyRegistered
              ? 'Opening your Participant Hub...'
              : 'Loading registration...'}
          </span>
        </div>
      </main>
    );
  }

  if (closedReason) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-12 bg-navy text-offwhite font-inter">
        <div className="max-w-md w-full p-7 sm:p-8 rounded-card border border-line bg-surface text-center space-y-5">
          <p className="text-[13px] font-semibold text-yellow">Registration status</p>
          <h1 className="font-display text-[28px] font-bold text-offwhite">
            Registrations are closed
          </h1>
          <p className="text-[15px] text-label-2 leading-relaxed">{closedReason}</p>
          <div className="flex flex-col gap-3 pt-2">
            {capacityFull && (
              <Link
                href="/waitlist"
                className="min-h-[48px] px-5 rounded-field bg-yellow text-navy font-semibold text-[15px] inline-flex items-center justify-center hover:opacity-95 transition-opacity"
              >
                Join Priority Waitlist
              </Link>
            )}
            <Link
              href="/"
              className={`min-h-[48px] px-5 rounded-field font-semibold text-[15px] inline-flex items-center justify-center transition-opacity ${
                capacityFull
                  ? 'border border-line bg-surface-raised text-offwhite hover:border-white/25'
                  : 'bg-yellow text-navy hover:opacity-95'
              }`}
            >
              Return Home
            </Link>
            <Link
              href="/find-registration"
              className="min-h-[44px] px-4 rounded-field border border-line bg-surface-raised text-offwhite text-[14px] font-medium inline-flex items-center justify-center hover:border-white/25 transition-colors"
            >
              Find my existing pass
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const minSize = Math.max(1, config?.settings?.minTeamSize ?? 2);
  const maxSize = Math.max(minSize, config?.settings?.maxTeamSize ?? 4);

  if (!user) {
    return (
      <AuthGate
        eventName={eventName}
        onGoogleSuccess={handleGatewayGoogleSuccess}
      />
    );
  }

  const steps: StepItem[] = [
    { num: 1, label: 'Team' },
    { num: 2, label: 'Roster' },
    ...(isPaidMode ? [{ num: 3 as const, label: 'Fee' }] : []),
  ];

  const handleBackStep = () => {
    setServerError(null);
    setStep((prev) => (prev === 3 ? 2 : 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderPrimaryAction = (formId?: string) =>
    step < totalSteps ? (
      <button
        type="button"
        key={`next-step-${step}`}
        onClick={(e) => {
          e.preventDefault();
          handleNextStep();
        }}
        className="flex-1 min-h-[48px] px-6 rounded-field bg-yellow text-navy font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/70 focus-visible:ring-offset-2 focus-visible:ring-offset-navy cursor-pointer"
      >
        <span>{step === 1 ? 'Continue to Roster' : 'Continue to Fee'}</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </button>
    ) : (
      <DynamicButton
        key={`submit-step-${step}`}
        type="submit"
        form={formId}
        state={submitState}
        disabled={submitting || submitState === 'success'}
        idleLabel={
          <>
            <span>
              {isPaidMode ? 'Submit Registration and Payment' : 'Submit Registration'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </>
        }
        loadingLabel={isPaidMode ? 'Verifying and submitting...' : 'Issuing your pass...'}
        successLabel={isPaidMode ? 'Submitted, redirecting...' : 'Pass issued, redirecting...'}
        errorLabel="Could not submit, try again"
        className="flex-1 min-h-[48px] px-6 rounded-field bg-yellow text-navy font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:opacity-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/70 focus-visible:ring-offset-2 focus-visible:ring-offset-navy cursor-pointer"
      />
    );

  return (
    <div className="min-h-screen bg-navy text-offwhite font-inter pb-28 lg:pb-16">
      {/* Top Navigation Bar */}
      <header className="border-b border-line bg-navy/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] text-[14px] font-medium text-label-2 hover:text-offwhite transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 rounded-field px-1"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="truncate">{eventName}</span>
          </Link>

          <div className="flex items-center gap-2.5">
            {ticket && (
              <Link
                href={`/register/success/${encodeURIComponent(ticket.teamId)}?token=${encodeURIComponent(ticket.token)}`}
                className="min-h-[40px] px-3.5 rounded-field bg-yellow text-navy font-semibold text-[13px] inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>View Pass</span>
              </Link>
            )}

            <div className="inline-flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-surface border border-line">
              {user.avatar ? (
                /* eslint-disable-next-line @next/next/no-img-element -- external Google avatar URL */
                <img
                  src={user.avatar}
                  alt=""
                  className="w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-yellow/20 text-yellow text-[12px] font-semibold flex items-center justify-center">
                  {(user.name || user.email || 'U').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="text-[13px] font-medium text-offwhite truncate max-w-[110px] hidden sm:inline">
                {user.name.split(' ')[0] || user.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="w-8 h-8 rounded-full flex items-center justify-center text-label-2 hover:text-offwhite hover:bg-surface-raised transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        {/* Split Studio Grid */}
        <div className="lg:grid lg:grid-cols-12 lg:gap-10 lg:items-start space-y-6 lg:space-y-0">
          {/* Mobile Compact Pass Preview (shown at top on < lg) */}
          <div className="lg:hidden">
            <PassPreview
              eventName={eventName}
              teamName={watchedTeamName}
              track={watchedTrack}
              members={watchedMembers}
              maxSize={maxSize}
              step={step}
              totalSteps={totalSteps}
              isPaidMode={isPaidMode}
              payableAmount={payableAmount}
            />
          </div>

          {/* Left Column: Registration Form */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* Heading */}
            <div className="space-y-2">
              <h1 className="font-display text-[32px] sm:text-[40px] font-bold tracking-tight leading-[1.1] text-offwhite">
                Register your team
              </h1>
              <p className="text-[15px] text-label-2 leading-relaxed">
                {minSize} to {maxSize} members per team. Member 1 leads check-in and event updates.{' '}
                <Link href="/find-team" className="text-yellow underline hover:opacity-90">
                  Looking for teammates?
                </Link>
              </p>
              {waitlistInvite && (
                <div className="rounded-field border border-yellow/40 bg-yellow/10 px-4 py-2.5 text-[13px] text-yellow font-medium">
                  Priority Waitlist Invite active: sign in with the invited Google email to complete registration.
                </div>
              )}
            </div>

            {/* Step Indicator */}
            <StepProgress
              steps={steps}
              currentStep={step}
              onSelectStep={(next) => {
                setServerError(null);
                setStep(next);
              }}
            />

            {serverError && (
              <div
                role="alert"
                className="p-4 rounded-card border border-danger/50 bg-danger/10 text-danger text-[14px] flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <form
              id="team-registration-form"
              onSubmit={(e) => {
                if (step < totalSteps) {
                  e.preventDefault();
                  handleNextStep();
                  return;
                }
                setServerError(null);
                handleSubmit(onSubmit, onInvalid)(e);
              }}
              noValidate
              className="space-y-6"
            >
              {/* Honeypot field */}
              <input type="text" {...register('honeypot')} className="hidden" tabIndex={-1} aria-hidden="true" />

              {/* STEP 1: Team and Track */}
              {step === 1 && (
                <section
                  key="step-1"
                  aria-label="Team and track"
                  className="rounded-card bg-surface border border-line p-5 sm:p-6 space-y-6 motion-safe:animate-fade-in"
                >
                  <div className="space-y-1">
                    <h2 className="font-display text-[22px] font-bold text-offwhite">
                      Team and track
                    </h2>
                    <p className="text-[14px] text-label-2">
                      Pick a memorable team name and the problem track you will build for.
                    </p>
                  </div>

                  <Field
                    id="team-name"
                    label="Team name"
                    placeholder="Agent Force"
                    autoComplete="off"
                    valid={Boolean(watchedTeamName.trim().length >= 3 && !errors.teamName)}
                    error={errors.teamName?.message as string | undefined}
                    helper="Shown on your Builder Pass, leaderboard, and certificates."
                    {...register('teamName')}
                  />

                  <TrackPicker
                    tracks={enrichedTracks}
                    value={watchedTrack}
                    onChange={(val) =>
                      setValue('track', val, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    error={errors.track?.message as string | undefined}
                  />

                  {(remainingSlots !== null ||
                    enrichedTracks.some(
                      (t) =>
                        typeof t.maxTeams === 'number' ||
                        getTrackRegisteredCount(t.title) > 0
                    )) && (
                    <div className="rounded-card bg-surface-raised border border-line p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="font-semibold text-offwhite">
                          Live track capacity
                        </span>
                        {remainingSlots !== null && (
                          <span className="text-yellow font-medium">
                            {remainingSlots} event {remainingSlots === 1 ? 'spot' : 'spots'} remaining
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {enrichedTracks.map((t) => {
                          const registered = getTrackRegisteredCount(t.title);
                          const hasCap = typeof t.maxTeams === 'number' && t.maxTeams > 0;
                          const spotsLeft = hasCap
                            ? Math.max(0, (t.maxTeams as number) - registered)
                            : null;
                          return (
                            <div
                              key={t.title}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-field bg-navy border border-line text-[12px]"
                            >
                              <span className="text-label-2 truncate">{t.title}</span>
                              {t.isFull ? (
                                <span className="text-red-400 font-semibold shrink-0">
                                  Full
                                </span>
                              ) : hasCap ? (
                                <span className="text-offwhite font-mono shrink-0">
                                  {registered}/{t.maxTeams} ({spotsLeft} left)
                                </span>
                              ) : (
                                <span className="text-label-3 font-mono shrink-0">
                                  {registered} registered
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* STEP 2: Team Roster */}
              {step === 2 && (
                <div
                  key="step-2"
                  className="space-y-4 motion-safe:animate-fade-in"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[22px] font-bold text-offwhite">
                        Team roster
                      </h2>
                      <p className="text-[14px] text-label-2">
                        {fields.length} of {maxSize} members added
                      </p>
                    </div>

                    {fields.length < maxSize && (
                      <button
                        type="button"
                        onClick={() =>
                          append({
                            name: '',
                            email: '',
                            phone: '',
                            college: '',
                            department: '',
                            year: '3',
                            registerNumber: '',
                          })
                        }
                        className="min-h-[44px] px-4 rounded-field border border-line bg-surface text-offwhite hover:border-yellow hover:text-yellow text-[14px] font-semibold inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                        <span>Add Member</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {fields.map((field, index) => (
                      <MemberCard
                        key={field.id}
                        index={index}
                        isLeader={index === 0}
                        canRemove={index > 0 && fields.length > minSize}
                        onRemove={() => remove(index)}
                        register={register}
                        values={watchedMembers[index] || {}}
                        errors={errors}
                        verifiedLeader={
                          index === 0 && user
                            ? {
                                email: user.email,
                                name: user.name,
                                avatar: user.avatar,
                              }
                            : null
                        }
                        onYearChange={(year) =>
                          setValue(`members.${index}.year` as const, year, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 3: Payment Step (Paid Mode) */}
              {step === 3 && isPaidMode && paymentCfg && (
                <div key="step-3" className="motion-safe:animate-fade-in">
                  <PaymentStep
                    payableAmount={payableAmount}
                    feeMode={paymentCfg.feeMode}
                    unitAmount={paymentCfg.amount}
                    memberCount={fields.length || 1}
                    upiQrUrl={paymentCfg.upiQrUrl}
                    upiId={paymentCfg.upiId}
                    upiDeepLink={upiDeepLink}
                    instructions={paymentCfg.instructions}
                    upiCopied={upiCopied}
                    onCopyUpi={copyUpiId}
                    paymentRef={paymentRef}
                    onPaymentRefChange={setPaymentRef}
                    uploadingPayment={uploadingPayment}
                    paymentScreenshotId={paymentScreenshotId}
                    paymentScreenshotName={paymentScreenshotName}
                    onPaymentUpload={handlePaymentUpload}
                    isAuthenticated={Boolean(user)}
                    authExpired={reauthNeeded}
                  />
                </div>
              )}

              {/* Rules Agreement (Final Step) */}
              {step === totalSteps && (
                <div className="p-5 rounded-card bg-surface border border-line space-y-2">
                  <label className="flex items-start gap-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      {...register('agreeRules')}
                      className="mt-1 w-5 h-5 rounded-[5px] border border-white/25 bg-surface-raised accent-yellow focus:ring-2 focus:ring-yellow/50 cursor-pointer shrink-0"
                    />
                    <span className="text-[14px] text-label-2 leading-relaxed">
                      Our team agrees to the hackathon code of conduct, will write all project code during the event sprint, and will bring valid college ID cards for desk check-in.
                    </span>
                  </label>
                  {errors.agreeRules && (
                    <p
                      role="alert"
                      className="flex items-start gap-1.5 text-[13px] text-danger pl-8"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{errors.agreeRules.message as string}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Re-Auth Prompt if Google Token Missing or Expired */}
              {step === totalSteps && (reauthNeeded || errors.googleToken) && (
                <div className="p-5 rounded-card border border-yellow/50 bg-surface space-y-3">
                  <div className="flex items-center gap-2 text-[15px] font-semibold text-offwhite">
                    <Lock className="w-4 h-4 text-yellow" aria-hidden="true" />
                    <span>
                      {reauthNeeded
                        ? 'Google session expired'
                        : 'Google sign-in required to submit'}
                    </span>
                  </div>
                  <p className="text-[14px] text-label-2 leading-relaxed">
                    {reauthNeeded
                      ? 'Your typed team and member details are still saved below. Sign in with Google again and submit.'
                      : 'Team Leader Google verification is required before submitting. Your details below are preserved.'}
                  </p>
                  <GoogleSignInButton
                    label="Sign in with Google Again"
                    onSuccess={async (u) => {
                      clearAuthExpired();
                      await login(u);
                      setValue('googleToken', u.token || '', {
                        shouldValidate: true,
                      });
                      setReauthNeeded(false);
                      toast.success('Google session refreshed. Submit to finish.');
                    }}
                  />
                </div>
              )}

              {/* Desktop Inline Action Bar */}
              <div className="hidden lg:flex items-center gap-3 pt-2">
                {step > 1 && (
                  <button
                    type="button"
                    key={`desktop-back-${step}`}
                    onClick={handleBackStep}
                    className="w-40 min-h-[48px] px-5 rounded-field border border-line bg-surface text-offwhite hover:border-white/25 font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                )}
                {renderPrimaryAction()}
              </div>
            </form>
          </div>

          {/* Right Column: Desktop Sticky Live Builder Pass */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-4">
            <PassPreview
              eventName={eventName}
              teamName={watchedTeamName}
              track={watchedTrack}
              members={watchedMembers}
              maxSize={maxSize}
              step={step}
              totalSteps={totalSteps}
              isPaidMode={isPaidMode}
              payableAmount={payableAmount}
            />
          </div>
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar (safe-area aware) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-navy/95 backdrop-blur-md border-t border-line px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          {step > 1 && (
            <button
              type="button"
              key={`mobile-back-${step}`}
              onClick={handleBackStep}
              className="min-h-[48px] px-4 rounded-field border border-line bg-surface text-offwhite font-semibold text-[15px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>
          )}
          {renderPrimaryAction('team-registration-form')}
        </div>
      </div>
    </div>
  );
}
