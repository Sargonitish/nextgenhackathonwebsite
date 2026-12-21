'use client';

import React, { forwardRef } from 'react';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';

export interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helper?: string;
  verified?: boolean;
  valid?: boolean;
  mono?: boolean;
}

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  {
    id,
    label,
    error,
    helper,
    verified,
    valid,
    mono = false,
    className = '',
    readOnly,
    ...props
  },
  ref
) {
  const inputId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-[13px] font-medium text-label-2 leading-tight"
        >
          {label}
        </label>
        {verified && (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-400">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>Verified</span>
          </span>
        )}
      </div>

      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          readOnly={readOnly}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : helper ? helperId : undefined}
          className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-field bg-surface-raised border text-[16px] leading-snug text-offwhite placeholder:text-label-3 transition-colors focus:outline-none focus:ring-2 focus:ring-yellow/40 focus:border-yellow ${
            mono ? 'font-mono tracking-wide' : 'font-inter'
          } ${
            error
              ? 'border-danger focus:border-danger focus:ring-danger/30'
              : readOnly
                ? 'border-line bg-navy/70 text-label-2 cursor-not-allowed'
                : 'border-line hover:border-white/20'
          } ${valid && !error ? 'pr-10' : ''} ${className}`}
          {...props}
        />
        {valid && !error && (
          <CheckCircle2
            className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-[13px] text-danger leading-snug"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helper ? (
        <p id={helperId} className="text-[13px] text-label-3 leading-snug">
          {helper}
        </p>
      ) : null}
    </div>
  );
});

export default Field;
