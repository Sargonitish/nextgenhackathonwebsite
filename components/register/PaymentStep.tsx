'use client';

import React, { useState, useEffect } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import Field from './Field';

interface PaymentStepProps {
  payableAmount: number;
  feeMode?: 'per_team' | 'per_member';
  unitAmount?: number;
  memberCount: number;
  upiQrUrl?: string;
  upiId?: string;
  upiDeepLink?: string;
  instructions?: string;
  upiCopied: boolean;
  onCopyUpi: () => void;
  paymentRef: string;
  onPaymentRefChange: (val: string) => void;
  uploadingPayment: boolean;
  paymentScreenshotId: string;
  paymentScreenshotName: string;
  onPaymentUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isAuthenticated?: boolean;
  authExpired?: boolean;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RECEIPT_BYTES = 3 * 1024 * 1024;

export default function PaymentStep({
  payableAmount,
  feeMode,
  unitAmount,
  memberCount,
  upiQrUrl,
  upiId,
  upiDeepLink,
  instructions,
  upiCopied,
  onCopyUpi,
  paymentRef,
  onPaymentRefChange,
  uploadingPayment,
  paymentScreenshotId,
  paymentScreenshotName,
  onPaymentUpload,
  isAuthenticated = true,
  authExpired = false,
}: PaymentStepProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const isValidType = file.type
        ? ALLOWED_IMAGE_TYPES.has(file.type)
        : /\.(jpe?g|png|webp)$/i.test(file.name);
      if (file.size <= MAX_RECEIPT_BYTES && isValidType) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(file));
      }
    }
    onPaymentUpload(e);
  };

  const cleanUtr = paymentRef.trim().toUpperCase();
  const isUtrValid = /^[A-Z0-9]{8,24}$/.test(cleanUtr);
  const canUpload = isAuthenticated && !authExpired;

  return (
    <section
      aria-label="Registration fee and UPI payment"
      className="rounded-card bg-surface border border-line p-5 sm:p-6 space-y-6"
    >
      {/* Amount Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-5 border-b border-line">
        <div className="space-y-1">
          <h2 className="font-display text-[22px] font-bold text-offwhite">
            Registration fee
          </h2>
          <p className="text-[14px] text-label-2">
            Pay via any UPI app, then enter your UTR and attach the receipt.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="font-display text-[28px] font-bold text-offwhite leading-none">
            INR {payableAmount}
          </p>
          {feeMode === 'per_member' && unitAmount ? (
            <p className="text-[13px] text-label-2 mt-1">
              INR {unitAmount} x {memberCount} members
            </p>
          ) : (
            <p className="text-[13px] text-label-2 mt-1">Per team</p>
          )}
        </div>
      </div>

      {/* Centered UPI QR & Copy Row */}
      <div className="flex flex-col items-center text-center space-y-4">
        {upiQrUrl && (
          <div className="p-4 rounded-card bg-white border border-white/20 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- dynamic UPI QR image URL */}
            <img
              src={upiQrUrl}
              alt="Official UPI payment QR code"
              className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
            />
          </div>
        )}

        {upiId && (
          <div className="w-full max-w-md space-y-3">
            <div className="flex items-center justify-between gap-2 p-2 pl-3.5 rounded-field bg-surface-raised border border-line">
              <code className="font-mono text-[14px] font-medium text-offwhite select-all truncate">
                {upiId}
              </code>
              <button
                type="button"
                onClick={onCopyUpi}
                className="min-h-[40px] px-3.5 rounded-[8px] bg-navy border border-line text-[13px] font-medium text-offwhite hover:border-white/30 inline-flex items-center gap-1.5 shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
              >
                {upiCopied ? (
                  <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 text-label-2" aria-hidden="true" />
                )}
                <span>{upiCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {upiDeepLink && (
              <a
                href={upiDeepLink}
                className="sm:hidden w-full min-h-[48px] px-4 rounded-field bg-yellow text-navy font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
                <span>Pay INR {payableAmount} with UPI App</span>
              </a>
            )}
          </div>
        )}

        {instructions && (
          <p className="text-[13px] text-label-2 leading-relaxed max-w-md">
            {instructions}
          </p>
        )}
      </div>

      {/* UTR + Receipt Upload */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-line">
        <Field
          id="payment-utr"
          label="UTR or transaction reference"
          value={paymentRef}
          onChange={(e) => onPaymentRefChange(e.target.value.toUpperCase())}
          placeholder="412345678901"
          maxLength={24}
          mono
          valid={isUtrValid}
          helper={
            cleanUtr.length > 0 && !isUtrValid
              ? 'Use 8 to 24 letters and digits from your UPI receipt.'
              : '8 to 24 characters from your UPI receipt.'
          }
        />

        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-label-2 leading-tight">
            Payment screenshot
          </span>
          <label
            className={`min-h-[48px] px-4 py-2.5 rounded-field border border-dashed transition-colors flex items-center gap-3 ${
              canUpload
                ? 'border-white/20 bg-surface-raised hover:border-yellow/70 cursor-pointer'
                : 'border-line bg-surface/50 opacity-70 cursor-not-allowed'
            }`}
          >
            {previewUrl && paymentScreenshotId ? (
              /* eslint-disable-next-line @next/next/no-img-element -- local blob object URL preview */
              <img
                src={previewUrl}
                alt="Uploaded receipt preview"
                className="w-9 h-9 rounded-[6px] object-cover border border-line shrink-0"
              />
            ) : uploadingPayment ? (
              <RefreshCw
                className="w-5 h-5 animate-spin text-yellow shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Upload className="w-5 h-5 text-label-2 shrink-0" aria-hidden="true" />
            )}

            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-offwhite truncate">
                {!canUpload
                  ? 'Sign in with Google to upload'
                  : uploadingPayment
                    ? 'Uploading screenshot...'
                    : paymentScreenshotId
                      ? paymentScreenshotName || 'Screenshot attached'
                      : 'Upload receipt image'}
              </p>
              <p className="text-[12px] text-label-3">JPG, PNG or WebP up to 3 MB</p>
            </div>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={uploadingPayment || !canUpload}
              className="sr-only"
            />
          </label>

          {paymentScreenshotId && (
            <p className="text-[13px] text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Receipt attached securely</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
