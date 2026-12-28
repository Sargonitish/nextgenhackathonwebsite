'use client';

import React from 'react';
import type { LucideIcon } from 'lucide-react';

export function PortalPageHeader({
  eyebrow,
  title,
  description,
  status,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  status?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--portal-hairline)]">
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--portal-label-2)]">
            <span>{eyebrow}</span>
            {status}
          </div>
        )}
        <h1 className="font-display text-2xl sm:text-[30px] font-bold tracking-tight text-[var(--portal-label)] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-[var(--portal-label-2)] max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function PortalCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  padded = true,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border border-[var(--portal-hairline)] bg-[var(--portal-surface)] ${
        padded ? 'p-5 sm:p-6' : ''
      } ${className}`}
    >
      {(title || action) && (
        <div
          className={`flex flex-wrap items-start justify-between gap-3 ${
            padded ? 'mb-4' : 'px-5 pt-5 pb-4 border-b border-[var(--portal-hairline)]'
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h2 className="text-[16px] font-semibold text-[var(--portal-label)] tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[13px] text-[var(--portal-label-2)] mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function PortalSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--portal-elevated)] border border-[var(--portal-hairline)] ${className}`}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              selected
                ? 'bg-[var(--portal-surface)] text-[var(--portal-label)] border border-[var(--portal-hairline-strong)]'
                : 'text-[var(--portal-label-2)] hover:text-[var(--portal-label)] border border-transparent'
            }`}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`portal-tabular font-mono text-[11px] px-1.5 py-0.5 rounded-md ${
                  selected
                    ? 'bg-white/10 text-[var(--portal-label)]'
                    : 'bg-white/5 text-[var(--portal-label-2)]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PortalStatusPill({
  tone = 'neutral',
  icon: Icon,
  children,
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  const toneStyles: Record<string, string> = {
    neutral:
      'bg-white/[0.06] border-[var(--portal-hairline-strong)] text-[var(--portal-label-2)]',
    accent:
      'bg-[#EA580C]/15 border-[#EA580C]/35 text-[var(--portal-accent-text)]',
    success:
      'bg-emerald-500/12 border-emerald-500/30 text-[var(--portal-success)]',
    warning:
      'bg-amber-500/12 border-amber-500/30 text-[var(--portal-warning)]',
    danger:
      'bg-red-500/12 border-red-500/30 text-[var(--portal-danger)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${toneStyles[tone]}`}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}

export function PortalEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--portal-hairline)] bg-[var(--portal-surface)] px-6 py-12 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-[var(--portal-elevated)] border border-[var(--portal-hairline)] flex items-center justify-center text-[var(--portal-label-2)]">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-sm">
        <p className="text-[15px] font-semibold text-[var(--portal-label)]">{title}</p>
        <p className="text-[13px] text-[var(--portal-label-2)] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
