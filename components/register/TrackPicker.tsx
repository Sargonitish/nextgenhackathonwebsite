'use client';

import React, { useRef } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Code2,
  Cpu,
  Globe,
  Layers,
  Shield,
  Sparkles,
} from 'lucide-react';

export interface TrackOption {
  title: string;
  description?: string;
  icon?: string;
  maxTeams?: number;
  isFull?: boolean;
}

interface TrackPickerProps {
  tracks: TrackOption[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

function getTrackIcon(title: string, index: number) {
  const lower = title.toLowerCase();
  if (lower.includes('ai') || lower.includes('agent') || lower.includes('ml')) {
    return Bot;
  }
  if (lower.includes('fintech') || lower.includes('security') || lower.includes('trust') || lower.includes('cyber')) {
    return Shield;
  }
  if (lower.includes('health') || lower.includes('bio') || lower.includes('med')) {
    return Sparkles;
  }
  if (lower.includes('web') || lower.includes('cloud') || lower.includes('open')) {
    return Globe;
  }
  if (lower.includes('hardware') || lower.includes('iot') || lower.includes('embed')) {
    return Cpu;
  }
  const fallbacks = [Layers, Code2, Bot, Globe];
  return fallbacks[index % fallbacks.length];
}

export default function TrackPicker({
  tracks,
  value,
  onChange,
  error,
}: TrackPickerProps) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const enabledIndices = tracks
      .map((t, i) => (t.isFull ? -1 : i))
      .filter((i) => i >= 0);
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(idx);
    let nextIdx: number | null = null;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextIdx = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      nextIdx =
        enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIdx = enabledIndices[0];
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIdx = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIdx !== null) {
      onChange(tracks[nextIdx].title);
      buttonsRef.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          id="track-picker-label"
          className="text-[13px] font-medium text-label-2"
        >
          Choose a challenge track
        </span>
        {tracks.length > 0 && (
          <span className="text-[12px] text-label-3">
            {tracks.length} tracks available
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-labelledby="track-picker-label"
        aria-invalid={error ? 'true' : 'false'}
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {tracks.map((track, idx) => {
          const isSelected = value === track.title;
          const isFull = Boolean(track.isFull);
          const Icon = getTrackIcon(track.title, idx);
          const isFirstTabbable =
            value ? isSelected : idx === tracks.findIndex((t) => !t.isFull);

          return (
            <button
              key={track.title}
              ref={(el) => {
                buttonsRef.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={isFull}
              tabIndex={isFirstTabbable ? 0 : -1}
              onClick={() => {
                if (!isFull) onChange(track.title);
              }}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`group text-left p-4 rounded-card border min-h-[76px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 flex items-start gap-3.5 ${
                isFull
                  ? 'border-line bg-surface/40 opacity-50 cursor-not-allowed'
                  : isSelected
                    ? 'border-yellow bg-yellow/10 shadow-[0_0_0_1px_rgba(234,88,12,0.4)] cursor-pointer'
                    : 'border-line bg-surface-raised/70 hover:bg-surface-raised hover:border-white/20 cursor-pointer'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-field flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-yellow text-navy'
                    : 'bg-navy text-label-2 border border-line group-hover:text-offwhite'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-offwhite leading-snug">
                    {track.title}
                  </span>
                  {isFull ? (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface border border-line text-label-3 shrink-0">
                      Full
                    </span>
                  ) : isSelected ? (
                    <span className="w-5 h-5 rounded-full bg-yellow text-navy flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full border border-white/20 shrink-0 group-hover:border-white/40"
                    />
                  )}
                </div>
                {track.description && (
                  <p className="text-[13px] text-label-2 line-clamp-2 leading-relaxed">
                    {track.description}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[13px] text-danger leading-snug"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
