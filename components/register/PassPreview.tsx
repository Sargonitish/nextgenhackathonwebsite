'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, ChevronUp, QrCode, Ticket } from 'lucide-react';
import type { MemberValues } from './MemberCard';

interface PassPreviewProps {
  eventName: string;
  teamName: string;
  track: string;
  members: MemberValues[];
  maxSize: number;
  step: 1 | 2 | 3;
  totalSteps: number;
  isPaidMode: boolean;
  payableAmount: number;
}

function getInitials(name?: string, fallbackIndex?: number): string {
  const clean = (name || '').trim();
  if (!clean) return fallbackIndex !== undefined ? `${fallbackIndex + 1}` : '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function PassPreview({
  eventName,
  teamName,
  track,
  members,
  maxSize,
  step,
  totalSteps,
  isPaidMode,
  payableAmount,
}: PassPreviewProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [allowTilt, setAllowTilt] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const lastMoveRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const update = () => {
      setAllowTilt(!reducedMotion.matches && !coarsePointer.matches);
    };
    update();
    reducedMotion.addEventListener('change', update);
    coarsePointer.addEventListener('change', update);
    return () => {
      reducedMotion.removeEventListener('change', update);
      coarsePointer.removeEventListener('change', update);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!allowTilt || !cardRef.current) return;
    const now = performance.now();
    if (now - lastMoveRef.current < 24) return;
    lastMoveRef.current = now;

    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const tiltY = (px - 0.5) * 9;
    const tiltX = (0.5 - py) * 9;

    cardRef.current.style.setProperty('--pass-rx', `${tiltX.toFixed(2)}deg`);
    cardRef.current.style.setProperty('--pass-ry', `${tiltY.toFixed(2)}deg`);
    cardRef.current.style.setProperty('--pass-gx', `${(px * 100).toFixed(1)}%`);
    cardRef.current.style.setProperty('--pass-gy', `${(py * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty('--pass-rx', '0deg');
    cardRef.current.style.setProperty('--pass-ry', '0deg');
  };

  const namedMembers = members.filter((m) => m?.name?.trim());
  const progressFraction = step / totalSteps;
  const ringRadius = 14;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressFraction);

  const passCardMarkup = (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: allowTilt
          ? 'perspective(900px) rotateX(var(--pass-rx, 0deg)) rotateY(var(--pass-ry, 0deg))'
          : undefined,
        willChange: allowTilt ? 'transform' : undefined,
      }}
      className="relative rounded-pass bg-surface border border-white/15 overflow-hidden transition-transform duration-200 ease-out motion-reduce:transition-none"
    >
      {/* Subtle metallic specular highlight */}
      {allowTilt && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(240px circle at var(--pass-gx, 50%) var(--pass-gy, 20%), rgba(245,245,247,0.08), transparent 70%)',
          }}
          className="pointer-events-none absolute inset-0"
        />
      )}

      {/* Pass Header */}
      <div className="relative px-6 pt-6 pb-5 border-b border-line flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-label-2">
            <Ticket className="w-3.5 h-3.5 text-yellow" aria-hidden="true" />
            <span>Builder Pass</span>
          </div>
          <p className="font-display text-[19px] font-bold text-offwhite tracking-tight">
            {eventName}
          </p>
        </div>

        {/* Step Progress Ring */}
        <div
          className="relative w-10 h-10 flex items-center justify-center shrink-0"
          aria-label={`Step ${step} of ${totalSteps}`}
        >
          <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
            <circle
              cx="18"
              cy="18"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="2.5"
            />
            <circle
              cx="18"
              cy="18"
              r={ringRadius}
              fill="none"
              stroke="#EA580C"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
              className="transition-all duration-300 motion-reduce:transition-none"
            />
          </svg>
          <span className="absolute font-mono text-[11px] font-semibold text-offwhite">
            {step}/{totalSteps}
          </span>
        </div>
      </div>

      {/* Dynamic Team & Track Fields */}
      <div className="relative px-6 py-5 space-y-5">
        <div className="space-y-1">
          <span className="block text-[12px] font-medium text-label-3">Team</span>
          <p
            key={teamName || 'empty-team'}
            className={`font-display text-[24px] font-bold leading-tight tracking-tight break-words motion-safe:animate-fade-in ${
              teamName.trim() ? 'text-offwhite' : 'text-label-3'
            }`}
          >
            {teamName.trim() || 'Your team name'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="block text-[12px] font-medium text-label-3">Track</span>
            <p
              key={track || 'empty-track'}
              className={`text-[14px] font-semibold leading-snug motion-safe:animate-fade-in ${
                track ? 'text-offwhite' : 'text-label-3'
              }`}
            >
              {track || 'Select a track'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="block text-[12px] font-medium text-label-3">
              {isPaidMode ? 'Entry fee' : 'Entry'}
            </span>
            <p className="text-[14px] font-semibold text-offwhite leading-snug">
              {isPaidMode ? `INR ${payableAmount}` : 'Free'}
            </p>
          </div>
        </div>

        {/* Member Avatar Initials */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-label-3">Roster</span>
            <span className="text-label-2">
              {members.length} of {maxSize} slots
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {members.map((m, idx) => {
              const filled = Boolean(m?.name?.trim());
              return (
                <div
                  key={idx}
                  title={m?.name?.trim() || `Member ${idx + 1}`}
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-semibold transition-colors ${
                    idx === 0
                      ? 'bg-yellow/20 text-yellow border border-yellow/50'
                      : filled
                        ? 'bg-surface-raised text-offwhite border border-white/20'
                        : 'bg-navy text-label-3 border border-dashed border-line'
                  }`}
                >
                  {getInitials(m?.name, idx)}
                </div>
              );
            })}
            {members.length < maxSize && (
              <div
                aria-hidden="true"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[13px] text-label-3 border border-dashed border-line"
              >
                +
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Perforated Divider + Decorative QR Slot */}
      <div className="relative px-6 py-5 border-t border-dashed border-line bg-navy/40 flex items-center gap-4">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-field bg-surface-raised border border-line flex items-center justify-center shrink-0 text-label-3"
        >
          <QrCode className="w-7 h-7 opacity-60" />
        </div>
        <div className="space-y-0.5 min-w-0">
          <p className="text-[13px] font-semibold text-offwhite">
            Check-in QR code
          </p>
          <p className="text-[12px] text-label-2 leading-snug">
            {isPaidMode
              ? 'Unlocks once your UPI receipt is verified.'
              : 'Issued immediately after you submit.'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact Expandable Chip */}
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={mobileExpanded}
          onClick={() => setMobileExpanded((prev) => !prev)}
          className="w-full min-h-[52px] px-4 py-3 rounded-card bg-surface border border-line flex items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-yellow/15 text-yellow flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-offwhite truncate">
                {teamName.trim() || 'Builder Pass preview'}
              </p>
              <p className="text-[12px] text-label-2 truncate">
                {track || 'No track yet'} · {namedMembers.length}/{members.length} named
              </p>
            </div>
          </div>
          <span className="text-label-2 shrink-0 inline-flex items-center gap-1 text-[13px]">
            <span>{mobileExpanded ? 'Hide' : 'Preview'}</span>
            {mobileExpanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {mobileExpanded && <div className="mt-3">{passCardMarkup}</div>}
      </div>

      {/* Desktop Sticky Pass */}
      <aside aria-label="Live Builder Pass preview" className="hidden lg:block lg:sticky lg:top-8">
        {passCardMarkup}
      </aside>
    </>
  );
}
