'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { UseFormRegister, FieldErrors } from 'react-hook-form';
import Field from './Field';
import YearSegmented from './YearSegmented';

export interface MemberValues {
  name?: string;
  email?: string;
  phone?: string;
  college?: string;
  department?: string;
  year?: string;
  registerNumber?: string;
}

interface MemberCardProps {
  index: number;
  isLeader: boolean;
  canRemove: boolean;
  onRemove: () => void;
  register: UseFormRegister<any>;
  values: MemberValues;
  errors?: FieldErrors<any>;
  onYearChange: (year: string) => void;
  verifiedLeader?: {
    email: string;
    name: string;
    avatar?: string;
  } | null;
}

function getInitials(name?: string, index?: number): string {
  const clean = (name || '').trim();
  if (!clean) return `M${(index ?? 0) + 1}`;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function MemberCard({
  index,
  isLeader,
  canRemove,
  onRemove,
  register,
  values,
  errors,
  onYearChange,
  verifiedLeader,
}: MemberCardProps) {
  const [collapsed, setCollapsed] = useState(false);

  const memberErrors = (errors?.members as any)?.[index];
  const hasErrors = Boolean(
    memberErrors && Object.keys(memberErrors).length > 0
  );

  const isComplete = Boolean(
    values?.name?.trim() &&
      values?.email?.trim() &&
      values?.phone?.trim()?.length === 10 &&
      values?.college?.trim() &&
      values?.department?.trim() &&
      values?.registerNumber?.trim() &&
      !hasErrors
  );

  // Never keep a card collapsed if validation errors appear on it
  useEffect(() => {
    if (hasErrors && collapsed) {
      setCollapsed(false);
    }
  }, [hasErrors, collapsed]);

  const initials = getInitials(values?.name, index);
  const displayName = values?.name?.trim() || (isLeader ? 'You, team leader' : `Member ${index + 1}`);
  const subtitle = isLeader
    ? verifiedLeader
      ? `Team leader (${verifiedLeader.email})`
      : 'Team leader and primary contact'
    : values?.college?.trim()
      ? `${values.college.trim()}${values.department?.trim() ? `, ${values.department.trim()}` : ''}`
      : `Team member ${index + 1}`;

  return (
    <section
      aria-label={isLeader ? 'Team leader details' : `Member ${index + 1} details`}
      className="rounded-card bg-surface border border-line overflow-hidden transition-colors"
    >
      {/* Header Row */}
      <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-line/80">
        <div className="flex items-center gap-3.5 min-w-0">
          {isLeader && verifiedLeader?.avatar ? (
            /* eslint-disable-next-line @next/next/no-img-element -- external Google avatar URL */
            <img
              src={verifiedLeader.avatar}
              alt=""
              className="w-10 h-10 rounded-full object-cover border border-line shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className={`w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0 ${
                isLeader
                  ? 'bg-yellow/15 text-yellow border border-yellow/40'
                  : 'bg-surface-raised text-offwhite border border-line'
              }`}
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-semibold text-offwhite truncate">
                {collapsed ? displayName : isLeader ? 'You, team leader' : `Member ${index + 1}`}
              </h3>
              {isComplete && (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ready</span>
                </span>
              )}
            </div>
            <p className="text-[13px] text-label-2 truncate">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isComplete && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              className="min-h-[44px] px-3 rounded-field text-[13px] font-medium text-label-2 hover:text-offwhite hover:bg-surface-raised inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
            >
              <span>{collapsed ? 'Edit' : 'Collapse'}</span>
              {collapsed ? (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}

          {canRemove && (
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove member ${index + 1}`}
              className="w-11 h-11 rounded-field flex items-center justify-center text-label-2 hover:text-danger hover:bg-danger/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-danger/60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Form Grid */}
      {!collapsed && (
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            id={`member-${index}-name`}
            label="Full name"
            placeholder="Alex Rivera"
            autoComplete={isLeader ? 'name' : 'off'}
            valid={Boolean(values?.name?.trim() && !memberErrors?.name)}
            error={memberErrors?.name?.message}
            {...register(`members.${index}.name` as const)}
          />

          <Field
            id={`member-${index}-email`}
            label="Email address"
            type="email"
            inputMode="email"
            placeholder="alex@college.edu"
            autoComplete={isLeader ? 'email' : 'off'}
            readOnly={isLeader && Boolean(verifiedLeader)}
            verified={isLeader && Boolean(verifiedLeader)}
            valid={Boolean(values?.email?.trim() && !memberErrors?.email)}
            error={memberErrors?.email?.message}
            {...register(`members.${index}.email` as const)}
          />

          <Field
            id={`member-${index}-phone`}
            label="Mobile number"
            type="tel"
            inputMode="tel"
            maxLength={10}
            placeholder="9876543210"
            autoComplete={isLeader ? 'tel-national' : 'off'}
            helper="10-digit Indian mobile number"
            valid={Boolean(values?.phone?.trim()?.length === 10 && !memberErrors?.phone)}
            error={memberErrors?.phone?.message}
            {...register(`members.${index}.phone` as const)}
          />

          <Field
            id={`member-${index}-college`}
            label="College or university"
            placeholder="Tagore Engineering College"
            autoComplete={isLeader ? 'organization' : 'off'}
            valid={Boolean(values?.college?.trim() && !memberErrors?.college)}
            error={memberErrors?.college?.message}
            {...register(`members.${index}.college` as const)}
          />

          <Field
            id={`member-${index}-department`}
            label="Department or branch"
            placeholder="Computer Science"
            valid={Boolean(values?.department?.trim() && !memberErrors?.department)}
            error={memberErrors?.department?.message}
            {...register(`members.${index}.department` as const)}
          />

          <Field
            id={`member-${index}-regno`}
            label="Register or roll number"
            placeholder="714021104001"
            mono
            valid={Boolean(values?.registerNumber?.trim() && !memberErrors?.registerNumber)}
            error={memberErrors?.registerNumber?.message}
            {...register(`members.${index}.registerNumber` as const)}
          />

          <div className="sm:col-span-2">
            <YearSegmented
              value={String(values?.year || '3')}
              onChange={onYearChange}
              memberIndex={index}
            />
          </div>
        </div>
      )}
    </section>
  );
}
