'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  Upload,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import GoogleSignInButton, {
  type GoogleVerifiedUser,
} from '@/components/public/GoogleSignInButton';
import type { StudentUser } from '@/context/StudentAuthContext';
import { JourneyStepper } from './JourneyStepper';

export interface PaymentViewState {
  status: 'pending' | 'rejected';
  amount?: string | null;
  reason?: string | null;
  teamName?: string | null;
}

export interface PaymentStatusViewProps {
  teamId: string;
  paymentView: PaymentViewState;
  user: StudentUser | null;
  authExpired: boolean;
  sessionNeedsSignIn: boolean;
  isSyncing: boolean;
  updatedLabel: string;
  onTriggerRefresh: () => void;
  onGoogleSignIn: (user: GoogleVerifiedUser) => Promise<void>;
  onAuthExpired: () => void;
  onPaymentResubmitted: (nextView: PaymentViewState) => void;
}

export function PaymentStatusView({
  teamId,
  paymentView,
  user,
  authExpired,
  sessionNeedsSignIn,
  isSyncing,
  updatedLabel,
  onTriggerRefresh,
  onGoogleSignIn,
  onAuthExpired,
  onPaymentResubmitted,
}: PaymentStatusViewProps) {
  const [resubmitUtr, setResubmitUtr] = useState('');
  const [resubmitScreenshotId, setResubmitScreenshotId] = useState('');
  const [resubmitScreenshotName, setResubmitScreenshotName] = useState('');
  const [uploadingResubmit, setUploadingResubmit] = useState(false);
  const [submittingResubmit, setSubmittingResubmit] = useState(false);

  const isRejected = paymentView.status === 'rejected';
  const needsGoogleReauth = !user || authExpired || sessionNeedsSignIn;

  const handleResubmitScreenshotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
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
          onAuthExpired();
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
          onAuthExpired();
        }
        toast.error(data.error || 'Failed to resubmit payment');
        return;
      }
      toast.success('Payment resubmitted. Verification is now pending.');
      onPaymentResubmitted({
        status: 'pending',
        amount:
          data.paymentAmount !== undefined
            ? String(data.paymentAmount)
            : paymentView.amount || null,
        reason: null,
        teamName: paymentView.teamName || null,
      });
    } catch {
      toast.error('Network error resubmitting payment');
    } finally {
      setSubmittingResubmit(false);
    }
  };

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
                  onSuccess={onGoogleSignIn}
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
                  onSuccess={onGoogleSignIn}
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
                  onClick={onTriggerRefresh}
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
