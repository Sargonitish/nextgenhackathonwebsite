'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface HeroBadge3DProps {
  title: string;
  durationLabel: string;
  feeLabel: string;
  minTeamSize: number;
  maxTeamSize: number;
  registrationOpen: boolean;
}

export default function HeroBadge3D({
  title,
  durationLabel,
  feeLabel,
  minTeamSize,
  maxTeamSize,
  registrationOpen,
}: HeroBadge3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rafLockRef = useRef<number | null>(null);
  const [animated, setAnimated] = useState(true);
  const [isCoarse, setIsCoarse] = useState(false);

  useEffect(() => {
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMq = window.matchMedia('(pointer: coarse)');

    const syncPreferences = () => {
      if (motionMq.matches) {
        setAnimated(false);
      }
      setIsCoarse(coarseMq.matches);
    };

    syncPreferences();
    motionMq.addEventListener('change', syncPreferences);
    coarseMq.addEventListener('change', syncPreferences);

    return () => {
      motionMq.removeEventListener('change', syncPreferences);
      coarseMq.removeEventListener('change', syncPreferences);
      if (rafLockRef.current !== null) {
        cancelAnimationFrame(rafLockRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!animated || isCoarse || e.pointerType === 'touch') return;
    const node = stageRef.current;
    if (!node) return;
    if (rafLockRef.current !== null) return;

    const clientX = e.clientX;
    const clientY = e.clientY;

    rafLockRef.current = requestAnimationFrame(() => {
      rafLockRef.current = null;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = (clientX - rect.left) / rect.width - 0.5;
      const ny = (clientY - rect.top) / rect.height - 0.5;

      const rx = (-ny * 14).toFixed(2);
      const ry = (nx * 18).toFixed(2);
      const sx = ((nx + 0.5) * 100).toFixed(1);
      const sy = ((ny + 0.5) * 100).toFixed(1);

      node.style.setProperty('--rx', `${rx}deg`);
      node.style.setProperty('--ry', `${ry}deg`);
      node.style.setProperty('--sx', `${sx}%`);
      node.style.setProperty('--sy', `${sy}%`);
    });
  };

  const handlePointerLeave = () => {
    const node = stageRef.current;
    if (!node) return;
    node.style.setProperty('--rx', '8deg');
    node.style.setProperty('--ry', '-12deg');
    node.style.setProperty('--sx', '35%');
    node.style.setProperty('--sy', '25%');
  };

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          Builder Pass // 3D
        </span>
        {!isCoarse && (
          <button
            type="button"
            onClick={() => setAnimated((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 border border-rule bg-paper-2 text-[11px] font-mono uppercase tracking-[0.1em] text-ink hover:border-signal transition-colors"
            aria-label={animated ? 'Pause 3D badge motion' : 'Play 3D badge motion'}
          >
            {animated ? (
              <>
                <Pause className="w-3 h-3 text-signal" aria-hidden="true" />
                <span>Pause 3D</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 text-signal" aria-hidden="true" />
                <span>Play 3D</span>
              </>
            )}
          </button>
        )}
      </div>

      <div
        className="studio-badge-perspective py-2"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div
          ref={stageRef}
          data-animated={animated && !isCoarse ? 'true' : 'false'}
          className="studio-badge-3d relative w-full min-h-[210px]"
        >
          {/* Extruded back depth plate */}
          <div
            aria-hidden="true"
            className="studio-badge-depth absolute inset-0 pointer-events-none"
          />

          {/* Main metallic front chassis (clipping confined to 2D face) */}
          <div className="studio-badge-face relative overflow-hidden p-5">
            <div aria-hidden="true" className="studio-badge-sheen absolute inset-0" />

            <div className="relative flex items-start justify-between gap-4 pb-4 border-b border-rule">
              <div className="studio-badge-layer-mid">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-signal mb-1">
                  HACKATHON CREDENTIAL
                </div>
                <div className="font-display text-lg font-semibold text-ink tracking-tight leading-snug">
                  {title}
                </div>
              </div>

              {/* Stylized non-scannable geometric pass emblem */}
              <svg
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="w-10 h-10 shrink-0 text-ink/85 studio-badge-layer-top"
                fill="none"
              >
                <rect x="1.5" y="1.5" width="37" height="37" stroke="currentColor" strokeOpacity="0.3" />
                <rect x="7" y="7" width="10" height="10" stroke="#EA580C" strokeWidth="1.5" />
                <rect x="23" y="7" width="10" height="10" fill="currentColor" fillOpacity="0.2" />
                <rect x="7" y="23" width="10" height="10" fill="currentColor" fillOpacity="0.2" />
                <path d="M23 23H33V33H23V23Z" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.5" />
                <rect x="10.5" y="10.5" width="3" height="3" fill="#EA580C" />
                <path d="M19 12H21M12 19V21M20 20V28M20 20H28" stroke="#EA580C" strokeWidth="1.5" />
              </svg>
            </div>

            <div className="relative pt-4 grid grid-cols-3 gap-3 font-mono text-[11px] studio-badge-layer-mid">
              <div>
                <div className="text-muted uppercase tracking-[0.1em] text-[10px]">Sprint</div>
                <div className="text-ink font-medium mt-0.5">{durationLabel}</div>
              </div>
              <div>
                <div className="text-muted uppercase tracking-[0.1em] text-[10px]">Squad</div>
                <div className="text-ink font-medium mt-0.5">
                  {minTeamSize}-{maxTeamSize}
                </div>
              </div>
              <div>
                <div className="text-muted uppercase tracking-[0.1em] text-[10px]">Entry</div>
                <div className="text-signal font-semibold mt-0.5 truncate">{feeLabel}</div>
              </div>
            </div>

            <div className="relative mt-4 pt-3 border-t border-rule flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
              <span className="text-muted">STATUS // {registrationOpen ? 'LIVE' : 'CLOSED'}</span>
              <span className="text-ink/80">UNIT-2026</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
