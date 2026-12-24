'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectDropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectDropdownProps {
  id?: string;
  value: string;
  options: SelectDropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  variant?: 'admin' | 'organizer' | 'public';
  disabled?: boolean;
  className?: string;
}

const VARIANT_STYLES = {
  admin: {
    trigger:
      'rounded-lg bg-black/40 border border-white/15 text-white text-xs px-3 py-2 min-h-[38px] hover:border-white/30 active:bg-black/60 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40',
    popover:
      'rounded-lg bg-[#12121c] border border-white/15 shadow-xl py-1',
    optionBase: 'text-xs px-3 py-2 min-h-[36px] text-neutral-200',
    optionActive: 'bg-white/10 text-white',
    optionSelected: 'bg-primary/15 text-primary font-semibold',
    optionHover: 'hover:bg-white/[0.08] hover:text-white',
    checkIcon: 'text-primary',
    chevron: 'text-neutral-400',
  },
  organizer: {
    trigger:
      'rounded-xl bg-black/30 border border-white/10 text-white text-xs font-medium px-3.5 py-2 min-h-[44px] hover:border-white/25 active:bg-black/50 focus-visible:outline-none focus-visible:border-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400/40',
    popover:
      'rounded-xl bg-[#0b0e17] border border-white/15 shadow-xl py-1',
    optionBase: 'text-xs px-3.5 py-2 min-h-[38px] text-slate-200',
    optionActive: 'bg-white/10 text-white',
    optionSelected: 'bg-cyan-500/15 text-cyan-300 font-semibold',
    optionHover: 'hover:bg-white/[0.08] hover:text-white',
    checkIcon: 'text-cyan-400',
    chevron: 'text-slate-400',
  },
  public: {
    trigger:
      'rounded-field bg-paper-2 border border-rule text-ink text-sm px-3.5 py-2 min-h-[44px] hover:border-ink/40 active:bg-surface-raised focus-visible:outline-none focus-visible:border-signal focus-visible:ring-2 focus-visible:ring-signal/40',
    popover:
      'rounded-field bg-paper-2 border border-rule shadow-hard-ink py-1',
    optionBase: 'text-sm px-3.5 py-2.5 min-h-[40px] text-ink/90',
    optionActive: 'bg-white/10 text-ink',
    optionSelected: 'bg-signal/15 text-signal font-semibold',
    optionHover: 'hover:bg-white/[0.07] hover:text-ink',
    checkIcon: 'text-signal',
    chevron: 'text-muted',
  },
} as const;

export default function SelectDropdown({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  ariaLabel,
  variant = 'admin',
  disabled = false,
  className = '',
}: SelectDropdownProps) {
  const reactId = useId();
  const triggerId = id || `select-trigger-${reactId}`;
  const listboxId = `select-listbox-${reactId}`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const typeaheadBufferRef = useRef('');
  const typeaheadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const styles = VARIANT_STYLES[variant];

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value]
  );

  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const enabledIndices = useMemo(
    () =>
      options
        .map((opt, idx) => (opt.disabled ? -1 : idx))
        .filter((idx) => idx >= 0),
    [options]
  );

  const getInitialActiveIndex = () => {
    if (selectedIndex >= 0 && !options[selectedIndex]?.disabled) {
      return selectedIndex;
    }
    return enabledIndices[0] ?? -1;
  };

  useEffect(() => {
    if (!open) return;
    function handleOutsidePointer(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('touchstart', handleOutsidePointer);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('touchstart', handleOutsidePointer);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (typeaheadTimeoutRef.current) {
        clearTimeout(typeaheadTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (open && activeIndex >= 0) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  const openMenu = (preferredIndex?: number) => {
    if (disabled || options.length === 0) return;
    const nextIdx =
      preferredIndex !== undefined && preferredIndex >= 0
        ? preferredIndex
        : getInitialActiveIndex();
    setActiveIndex(nextIdx);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const commitOption = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    if (opt.value !== value) {
      onChange(opt.value);
    }
    closeMenu(true);
  };

  const moveActive = (direction: 1 | -1) => {
    if (enabledIndices.length === 0) return;
    const currentPos = enabledIndices.indexOf(activeIndex);
    if (currentPos === -1) {
      setActiveIndex(
        direction === 1
          ? enabledIndices[0]
          : enabledIndices[enabledIndices.length - 1]
      );
      return;
    }
    const nextPos = Math.min(
      enabledIndices.length - 1,
      Math.max(0, currentPos + direction)
    );
    setActiveIndex(enabledIndices[nextPos]);
  };

  const handleTypeahead = (char: string) => {
    if (enabledIndices.length === 0) return;
    if (typeaheadTimeoutRef.current) {
      clearTimeout(typeaheadTimeoutRef.current);
    }

    const lowerChar = char.toLowerCase();
    const prevBuffer = typeaheadBufferRef.current;
    const nextBuffer = prevBuffer + lowerChar;
    typeaheadBufferRef.current = nextBuffer;

    typeaheadTimeoutRef.current = setTimeout(() => {
      typeaheadBufferRef.current = '';
    }, 500);

    const searchFrom = activeIndex >= 0 ? activeIndex : -1;
    const findMatch = (prefix: string, startAfterIdx: number) => {
      const ordered = [
        ...enabledIndices.filter((i) => i > startAfterIdx),
        ...enabledIndices.filter((i) => i <= startAfterIdx),
      ];
      return ordered.find((i) =>
        options[i].label.trim().toLowerCase().startsWith(prefix)
      );
    };

    let matched = findMatch(nextBuffer, searchFrom);
    if (matched === undefined && nextBuffer.length > 1) {
      // Repeated single character cycles through matches starting with that char
      const allSame = nextBuffer.split('').every((c) => c === lowerChar);
      if (allSame) {
        matched = findMatch(lowerChar, searchFrom);
      }
    }
    if (matched === undefined) {
      matched = findMatch(lowerChar, searchFrom);
    }

    if (matched !== undefined) {
      if (!open) {
        openMenu(matched);
      } else {
        setActiveIndex(matched);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu(
          e.key === 'ArrowUp'
            ? selectedIndex >= 0 && !options[selectedIndex]?.disabled
              ? selectedIndex
              : enabledIndices[enabledIndices.length - 1]
            : undefined
        );
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        openMenu(enabledIndices[0]);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        openMenu(enabledIndices[enabledIndices.length - 1]);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') {
        e.preventDefault();
        handleTypeahead(e.key);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        e.preventDefault();
        if (enabledIndices.length > 0) setActiveIndex(enabledIndices[0]);
        break;
      case 'End':
        e.preventDefault();
        if (enabledIndices.length > 0) {
          setActiveIndex(enabledIndices[enabledIndices.length - 1]);
        }
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (activeIndex >= 0) {
          commitOption(activeIndex);
        } else {
          closeMenu(true);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          handleTypeahead(e.key);
        }
        break;
    }
  };

  const activeDescendantId =
    open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? activeDescendantId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`w-full inline-flex items-center justify-between gap-2 text-left transition-colors ${
          styles.trigger
        } ${
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer'
        }`}
      >
        <span className={`truncate ${selectedOption ? '' : 'opacity-65'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            styles.chevron
          } ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className={`absolute left-0 right-0 mt-1.5 min-w-full w-max max-w-[min(24rem,90vw)] max-h-64 overflow-y-auto z-50 ${styles.popover}`}
        >
          {options.length === 0 ? (
            <div className={`${styles.optionBase} opacity-60 cursor-default`}>
              No options available
            </div>
          ) : (
            options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              const isDisabled = Boolean(opt.disabled);

              return (
                <div
                  key={`${opt.value}-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={isDisabled || undefined}
                  onMouseEnter={() => {
                    if (!isDisabled) setActiveIndex(idx);
                  }}
                  onMouseDown={(e) => {
                    // Prevent trigger button blur before click completes
                    e.preventDefault();
                  }}
                  onClick={() => {
                    if (!isDisabled) commitOption(idx);
                  }}
                  className={`flex items-center justify-between gap-2.5 transition-colors select-none ${
                    styles.optionBase
                  } ${
                    isDisabled
                      ? 'opacity-40 cursor-not-allowed'
                      : isSelected
                        ? `${styles.optionSelected} ${isActive ? styles.optionActive : ''} cursor-pointer`
                        : isActive
                          ? `${styles.optionActive} cursor-pointer`
                          : `${styles.optionHover} cursor-pointer`
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${styles.checkIcon}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
