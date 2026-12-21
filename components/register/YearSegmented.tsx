'use client';

import React, { useRef } from 'react';

const YEAR_OPTIONS = [
  { value: '1', label: '1st', fullLabel: '1st Year' },
  { value: '2', label: '2nd', fullLabel: '2nd Year' },
  { value: '3', label: '3rd', fullLabel: '3rd Year' },
  { value: '4', label: '4th', fullLabel: '4th Year' },
  { value: '5', label: 'PG', fullLabel: '5th Year or Postgraduate' },
];

interface YearSegmentedProps {
  value: string;
  onChange: (value: string) => void;
  memberIndex: number;
}

export default function YearSegmented({
  value,
  onChange,
  memberIndex,
}: YearSegmentedProps) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const labelId = `year-segmented-label-${memberIndex}`;

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextIdx = (idx + 1) % YEAR_OPTIONS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      nextIdx = (idx - 1 + YEAR_OPTIONS.length) % YEAR_OPTIONS.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIdx = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIdx = YEAR_OPTIONS.length - 1;
    }
    if (nextIdx !== null) {
      onChange(YEAR_OPTIONS[nextIdx].value);
      buttonsRef.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="space-y-1.5">
      <span id={labelId} className="block text-[13px] font-medium text-label-2 leading-tight">
        Year of study
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid grid-cols-5 p-1 rounded-field bg-navy border border-line gap-1 min-h-[48px]"
      >
        {YEAR_OPTIONS.map((opt, idx) => {
          const isSelected = String(value || '3') === opt.value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                buttonsRef.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={opt.fullLabel}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`min-h-[38px] rounded-[7px] text-[14px] font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 cursor-pointer ${
                isSelected
                  ? 'bg-yellow text-navy shadow-sm'
                  : 'text-label-2 hover:text-offwhite hover:bg-surface-raised'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
