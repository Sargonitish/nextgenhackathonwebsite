'use client';

import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  num: 1 | 2 | 3;
  label: string;
}

interface StepProgressProps {
  steps: StepItem[];
  currentStep: 1 | 2 | 3;
  onSelectStep: (step: 1 | 2 | 3) => void;
}

export default function StepProgress({
  steps,
  currentStep,
  onSelectStep,
}: StepProgressProps) {
  return (
    <nav aria-label="Registration progress" className="w-full">
      <ol className="flex items-center">
        {steps.map((item, idx) => {
          const isActive = currentStep === item.num;
          const isCompleted = currentStep > item.num;
          const isLast = idx === steps.length - 1;

          return (
            <li
              key={item.num}
              className={`flex items-center ${isLast ? 'flex-none' : 'flex-1'}`}
            >
              <button
                type="button"
                disabled={!isCompleted}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => {
                  if (isCompleted) onSelectStep(item.num);
                }}
                className={`group inline-flex items-center gap-2.5 min-h-[44px] pr-2 rounded-field focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow/60 transition-colors ${
                  isCompleted ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-semibold transition-colors shrink-0 ${
                    isActive
                      ? 'bg-yellow text-navy'
                      : isCompleted
                        ? 'bg-yellow/20 text-yellow border border-yellow/50 group-hover:bg-yellow group-hover:text-navy'
                        : 'bg-surface-raised text-label-3 border border-line'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    item.num
                  )}
                </span>
                <span
                  className={`text-[14px] font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-offwhite'
                      : isCompleted
                        ? 'text-label-2 group-hover:text-offwhite'
                        : 'text-label-3'
                  }`}
                >
                  {item.label}
                </span>
              </button>

              {!isLast && (
                <div
                  aria-hidden="true"
                  className="flex-1 h-[2px] mx-2 sm:mx-3 rounded-full bg-surface-raised overflow-hidden"
                >
                  <div
                    className={`h-full bg-yellow transition-all duration-300 motion-reduce:transition-none ${
                      isCompleted ? 'w-full' : 'w-0'
                    }`}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
