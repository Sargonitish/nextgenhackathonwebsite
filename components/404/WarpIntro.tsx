'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Play, Home, UserPlus, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { gsap } from '@/lib/gsap';
import { CONFIG, ChaosEventType } from './warpEngine';
import { loadSoundPreference, setSoundPreference } from './sound';

const WarpGame = dynamic(() => import('./WarpGame'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-navy font-mono text-xs text-yellow">
      INITIALIZING HYPERSPACE ENGINE...
    </div>
  ),
});

export default function WarpIntro() {
  const pathname = usePathname() || '/unknown';
  const searchParams = useSearchParams();
  const router = useRouter();

  // Truncate missing path to 40 chars
  const rawPath = pathname.length > 40 ? `${pathname.slice(0, 37)}...` : pathname;
  const debugEvent = (searchParams.get('debugEvent') as ChaosEventType | null) || null;
  const debugTargetParam = Number(searchParams.get('debugTarget'));
  const targetLy =
    Number.isFinite(debugTargetParam) && debugTargetParam > 0
      ? debugTargetParam
      : CONFIG.TARGET_LY;

  const [motionEnabled, setMotionEnabled] = useState(true);
  const [reducedMotionSystem, setReducedMotionSystem] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [calmBypassed, setCalmBypassed] = useState(false);
  const [typedLineCount, setTypedLineCount] = useState(0);

  const hero404Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSoundEnabled(loadSoundPreference());
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotionSystem(mq.matches);
    if (mq.matches) {
      setMotionEnabled(false);
      setIntroDone(true);
    }
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotionSystem(e.matches);
      if (e.matches) setMotionEnabled(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Global H key escape hatch
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        router.push('/');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  // 2-second skippable intro sequence
  useEffect(() => {
    if (!motionEnabled || playing) {
      setTypedLineCount(3);
      setIntroDone(true);
      return;
    }

    const t1 = setTimeout(() => setTypedLineCount(1), 220);
    const t2 = setTimeout(() => setTypedLineCount(2), 620);
    const t3 = setTimeout(() => setTypedLineCount(3), 1020);
    const t4 = setTimeout(() => setIntroDone(true), 1900);

    if (hero404Ref.current) {
      gsap.fromTo(
        hero404Ref.current,
        { scale: 1.5, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.55, delay: 1.05, ease: 'back.out(1.7)' }
      );
    }

    const skip = () => {
      setTypedLineCount(3);
      setIntroDone(true);
    };
    window.addEventListener('keydown', skip, { once: true });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      window.removeEventListener('keydown', skip);
    };
  }, [motionEnabled, playing]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundPreference(next);
  };

  const toggleMotion = () => {
    setMotionEnabled((prev) => !prev);
  };

  const showCalmMode = (reducedMotionSystem || !motionEnabled) && !calmBypassed && !playing;

  return (
    <div className="min-h-dvh bg-navy text-offwhite relative overflow-hidden font-mono flex flex-col">
      {/* Static Blueprint grid for non-playing screens */}
      {!playing && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(242,239,230,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(242,239,230,0.12) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      )}

      {/* Always-Available Fixed Escape Hatch (Top-Left, never rotated or covered) */}
      <Link
        href="/"
        className="fixed top-3 left-3 z-50 min-h-[44px] px-4 py-2 bg-navy/95 border border-yellow text-yellow hover:bg-yellow hover:text-navy font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 shadow-hard-sm transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>HOME</span>
      </Link>

      {/* Corner Accessibility & Audio Controls (Bottom-Left during play, Top-Right on intro) */}
      <div
        className={`fixed z-50 flex items-center gap-2 ${
          playing ? 'bottom-3 left-3' : 'top-3 right-3'
        }`}
      >
        <button
          type="button"
          onClick={toggleMotion}
          className="min-h-[44px] px-3 py-2 bg-navy/95 border border-line hover:border-yellow text-offwhite text-[11px] font-bold uppercase tracking-wider cursor-pointer"
        >
          MOTION: {motionEnabled ? 'ON' : 'OFF'}
        </button>
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
          className="min-h-[44px] px-3 py-2 bg-navy/95 border border-line hover:border-yellow text-offwhite text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-yellow" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>SOUND: {soundEnabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* Main Content */}
      {playing ? (
        <WarpGame
          motionEnabled={motionEnabled}
          debugEvent={debugEvent}
          targetLy={targetLy}
        />
      ) : showCalmMode ? (
        /* CALM MODE (prefers-reduced-motion or MOTION: OFF) */
        <main className="relative z-10 flex-1 flex items-center justify-center p-4 pt-20 pb-16">
          <div className="max-w-xl w-full border border-line bg-[#0c223f] p-6 sm:p-8 shadow-hard space-y-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-yellow/50 bg-yellow/10 text-yellow text-[11px] font-bold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              <span>CALM MODE // STATIC STARFIELD</span>
            </div>

            <div>
              <div className="font-display font-black text-6xl sm:text-7xl text-yellow leading-none">
                404
              </div>
              <h1 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-offwhite">
                Page not found
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-offwhite/75 break-all">
                Route <code className="text-yellow">{rawPath}</code> is lost in hyperspace.
              </p>
            </div>

            <div className="border border-line bg-navy p-4 space-y-1">
              <div className="font-display font-black text-2xl text-offwhite">
                GG. <span className="text-yellow font-mono text-base">…but not enough.</span>
              </div>
              <p className="text-xs text-offwhite/70">
                Reduced motion is active so the hyperspace mini-game is paused.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/"
                className="min-h-[44px] px-5 py-2.5 bg-yellow text-navy font-bold uppercase text-xs inline-flex items-center gap-2 border border-yellow shadow-hard-sm"
              >
                <Home className="w-4 h-4" />
                <span>WARP HOME</span>
              </Link>
              <Link
                href="/register"
                className="min-h-[44px] px-5 py-2.5 bg-navy text-offwhite font-bold uppercase text-xs inline-flex items-center gap-2 border border-line hover:border-yellow hover:text-yellow"
              >
                <UserPlus className="w-4 h-4" />
                <span>REGISTER</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCalmBypassed(true);
                  setPlaying(true);
                }}
                className="min-h-[44px] px-5 py-2.5 bg-navy text-offwhite/85 font-bold uppercase text-xs inline-flex items-center gap-2 border border-line hover:border-yellow hover:text-yellow cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>PLAY ANYWAY</span>
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* INTRO SEQUENCE (2s, skippable with any key or tap) */
        <main
          onClick={() => {
            if (!introDone) {
              setTypedLineCount(3);
              setIntroDone(true);
            }
          }}
          className="relative z-10 flex-1 flex items-center justify-center p-4 pt-20 pb-16"
        >
          <div className="max-w-2xl w-full border border-line bg-[#0c223f]/95 p-6 sm:p-10 shadow-hard space-y-6">
            <div className="bg-navy border border-line p-4 text-xs space-y-1.5 min-h-[88px]">
              {typedLineCount >= 1 && (
                <div className="text-offwhite break-all">
                  &gt; ROUTE <span className="text-yellow">{rawPath}</span> NOT FOUND
                </div>
              )}
              {typedLineCount >= 2 && (
                <div className="text-[#FF4D4D]">
                  &gt; NAVIGATION SYSTEM: panicking
                </div>
              )}
              {typedLineCount >= 3 && (
                <div className="text-yellow font-bold">
                  &gt; ENGAGING WARP DRIVE ANYWAY
                </div>
              )}
            </div>

            <div ref={hero404Ref} className="text-center space-y-2">
              <div className="font-display font-black text-7xl sm:text-8xl text-yellow tracking-tight leading-none drop-shadow-[6px_6px_0_rgba(242,239,230,0.2)]">
                404
              </div>
              <h1 className="font-display font-bold text-xl sm:text-2xl text-offwhite">
                Page not found — Warp Drive Failure
              </h1>
              <p className="text-xs sm:text-sm text-offwhite/80 max-w-md mx-auto leading-relaxed">
                Fly {targetLy} lightyears to escape. Good luck. You&apos;ll need it.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaying(true);
                }}
                className="min-h-[44px] px-7 py-3 bg-yellow text-navy font-bold uppercase tracking-wider text-xs sm:text-sm inline-flex items-center gap-2 border border-yellow shadow-hard hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-hard-sm transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-navy" />
                <span>[ START ]</span>
              </button>

              <Link
                href="/"
                onClick={(e) => e.stopPropagation()}
                className="min-h-[44px] px-5 py-3 bg-navy text-offwhite font-bold uppercase tracking-wider text-xs inline-flex items-center gap-2 border border-line hover:border-yellow hover:text-yellow transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>HOME</span>
              </Link>

              <Link
                href="/register"
                onClick={(e) => e.stopPropagation()}
                className="min-h-[44px] px-5 py-3 bg-navy text-offwhite font-bold uppercase tracking-wider text-xs inline-flex items-center gap-2 border border-line hover:border-yellow hover:text-yellow transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>REGISTER</span>
              </Link>
            </div>

            <p className="text-center text-[11px] text-offwhite/55">
              Controls: Mouse, Arrow Keys / WASD, or Drag on Mobile. Press H anytime to go Home.
            </p>
          </div>
        </main>
      )}
    </div>
  );
}
