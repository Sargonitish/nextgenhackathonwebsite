'use client';

import { useState, useEffect } from 'react';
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
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<DynamicButtonState>('idle');
  const [closedReason, setClosedReason] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [reauthNeeded, setReauthNeeded] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentScreenshotId, setPaymentScreenshotId] = useState('');
  const [paymentScreenshotName, setPaymentScreenshotName] = useState('');
  const [uploadingPayment, setUploadingPayment] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [upiCopied, setUpiCopied] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { user, ticket, login, logout, refreshTicket } = useStudentAuth();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    trigger,
    setError,
    formState: { errors },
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

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'members',
  });

  const watchedTeamName = watch('teamName') || '';
  const watchedTrack = watch('track') || '';
  const watchedMembers = watch('members') || [];

  // Sync logged-in Google user into Leader form fields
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
      if (user.token) {
        setReauthNeeded(false);
      }
    }
  }, [user, setValue]);

  useEffect(() => {
    async function loadConfig() {
      try {
        const res = await fetch('/api/public/site');
        if (res.ok) {
          const data = await res.json();
          if (!data.event) {
            setClosedReason('No active hackathon is open for registration.');
            setLoading(false);
            return;
          }

          const s = data.event.settings;
          if (!s?.registrationOpen) {
            setClosedReason('Registrations have been closed by the organizing committee.');
          } else if (
            s.registrationDeadline &&
            new Date() > new Date(s.registrationDeadline)
          ) {
            setClosedReason('The registration deadline has passed.');
          }

          setConfig(data.event);

          // Pre-select track when navigated from /tracks/[slug]
          const requestedTrack = new URLSearchParams(window.location.search).get(
            'track'
          );
          if (requestedTrack && Array.isArray(data.event.tracks)) {
            const matchedTrack = data.event.tracks.find(
              (t: { title: string }) =>
                t.title.toLowerCase() === requestedTrack.toLowerCase()
            );
            if (matchedTrack) {
              setValue('track', matchedTrack.title, { shouldValidate: true });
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
  }, [setValue]);

  const handleGatewayGoogleSuccess = async (googleUser: GoogleVerifiedUser) => {
    const existingTicket = await login(googleUser);
    toast.success(`Welcome, ${googleUser.name}`);
    if (existingTicket) {
      toast.info(
        `Active pass located for team: ${existingTicket.teamName || existingTicket.teamId}`
      );
    }
  };

  const handleLogout = () => {
    logout();
    setValue('members.0.email', '');
    setValue('members.0.name', '');
    setValue('leaderGoogleId', '');
    setValue('isGoogleVerified', false);
    setValue('googleAvatar', '');
    setManualMode(false);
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

  const handleNextStep = async () => {
    setServerError(null);
    if (step === 1) {
      const ok = await trigger(['teamName', 'track']);
      if (!ok) {
        toast.error('Enter your team name and choose a challenge track.');
        return;
      }
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (step === 2 && isPaidMode) {
      const ok = await trigger('members');
      const currentMembers = watch('members') || [];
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
    if (!user?.token) {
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
      formData.append('googleToken', user.token);
      const res = await fetch('/api/public/upload-payment', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setReauthNeeded(true);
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

  const onSubmit = async (values: any) => {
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
        googleToken: user?.token || values.googleToken || '',
        leaderGoogleId: user?.googleId || undefined,
        isGoogleVerified: Boolean(user),
        googleAvatar: user?.avatar || undefined,
        ...(isPaidMode
          ? {
              paymentRef: paymentRef.trim().toUpperCase(),
              paymentScreenshotId,
            }
          : {}),
      };

      const res = await fetch('/api/public/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setReauthNeeded(true);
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

      setSubmitState('success');
      if (data.paymentStatus === 'pending' || !data.token) {
        toast.success('Registration submitted. Payment verification is pending.');
        router.push(
          `/register/success/${data.teamId}?status=pending&amount=${data.paymentAmount ?? payableAmount}`
        );
      } else {
        toast.success('Registration complete. Opening your Builder Pass.');
        router.push(`/register/success/${data.teamId}?token=${data.token}`);
      }
    } catch {
      toast.error('Network error during registration');
      setSubmitState('error');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-navy text-offwhite font-inter text-[15px]">
        <div className="inline-flex items-center gap-2.5 text-label-2">
          <RefreshCw className="w-5 h-5 animate-spin text-yellow" aria-hidden="true" />
          <span>Loading registration...</span>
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
            <Link
              href="/"
              className="min-h-[48px] px-5 rounded-field bg-yellow text-navy font-semibold text-[15px] inline-flex items-center justify-center hover:opacity-95 transition-opacity"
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

  const minSize = config?.settings?.minTeamSize ?? 2;
  const maxSize = config?.settings?.maxTeamSize ?? 4;

  if (!user && !manualMode) {
    return (
      <AuthGate
        eventName={eventName}
        onGoogleSuccess={handleGatewayGoogleSuccess}
        onManualMode={() => setManualMode(true)}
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
                href={`/register/success/${ticket.teamId}?token=${ticket.token}`}
                className="min-h-[40px] px-3.5 rounded-field bg-yellow text-navy font-semibold text-[13px] inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>View Pass</span>
              </Link>
            )}

            {user ? (
              <div className="inline-flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-surface border border-line">
                {user.avatar ? (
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
            ) : (
              <span className="text-[13px] text-label-2 px-2.5 py-1 rounded-full bg-surface border border-line">
                Manual mode
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        {/* Existing Ticket Banner */}
        {ticket && (
          <div className="mb-6 p-4 sm:p-5 rounded-card bg-surface border border-yellow/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-field bg-yellow/15 text-yellow flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="space-y-0.5">
                <p className="text-[15px] font-semibold text-offwhite">
                  You already have a pass for {ticket.teamName || ticket.teamId}
                </p>
                <p className="text-[13px] text-label-2">
                  Pass ID <span className="font-mono text-offwhite">{ticket.teamId}</span>. Open your existing ticket or register another team below.
                </p>
              </div>
            </div>
            <Link
              href={`/register/success/${ticket.teamId}?token=${ticket.token}`}
              className="min-h-[44px] px-4 rounded-field bg-yellow text-navy font-semibold text-[14px] inline-flex items-center justify-center gap-1.5 shrink-0 hover:opacity-95 transition-opacity"
            >
              <span>View Pass</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        )}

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
                {minSize} to {maxSize} members per team. Member 1 leads check-in and event updates.
              </p>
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
                handleSubmit(onSubmit)(e);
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
                    valid={Boolean(watchedTeamName.trim().length >= 2 && !errors.teamName)}
                    error={errors.teamName?.message as string | undefined}
                    helper="Shown on your Builder Pass, leaderboard, and certificates."
                    {...register('teamName')}
                  />

                  <TrackPicker
                    tracks={config?.tracks || []}
                    value={watchedTrack}
                    onChange={(val) =>
                      setValue('track', val, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    error={errors.track?.message as string | undefined}
                  />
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
