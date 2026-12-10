'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RotateCcw, Home, UserPlus, Ticket } from 'lucide-react';

interface GameOverProps {
  scoreLy: number;
  bestLy: number;
  isNewBest: boolean;
  won: boolean;
  targetLy: number;
  motionEnabled: boolean;
  onRetry: () => void;
}

function getRoast(scoreLy: number): string {
  if (scoreLy < 50) return 'You hit undefined. Classic.';
  if (scoreLy < 150) return 'You made it further than our first deploy.';
  if (scoreLy < 300) return 'Respectable. Still lost though.';
  return 'SO close. The homepage could see you.';
}

const CONFETTI_ITEMS = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.2 + 3) % 96}%`,
  delay: `${(i % 6) * 0.12}s`,
  duration: `${1.8 + (i % 4) * 0.4}s`,
}));

export default function GameOver({
  scoreLy,
  bestLy,
  isNewBest,
  won,
  targetLy,
  motionEnabled,
  onRetry,
}: GameOverProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<'freeze' | 'gg' | 'typed'>(
    motionEnabled ? 'freeze' : 'typed'
  );
  const [typedText, setTypedText] = useState(
    motionEnabled ? '' : '…but not enough.'
  );
  const [redirectSec, setRedirectSec] = useState(4);
  const [redirectCancelled, setRedirectCancelled] = useState(false);

  // Lose sequence: 300ms freeze -> GG. slams in -> 1.2s pause -> type "...but not enough."
  useEffect(() => {
    if (won || !motionEnabled) return;
    setPhase('freeze');
    setTypedText('');

    const t1 = setTimeout(() => setPhase('gg'), 300);
    const t2 = setTimeout(() => {
      setPhase('typed');
      const full = '…but not enough.';
      let idx = 0;
      const iv = setInterval(() => {
        idx += 1;
        setTypedText(full.slice(0, idx));
        if (idx >= full.length) clearInterval(iv);
      }, 42);
    }, 1500); // 300ms freeze + 1200ms pause

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [won, motionEnabled]);

  // Win sequence: single flash + 4s auto-redirect with Stay here cancel
  useEffect(() => {
    if (!won || redirectCancelled) return;
    if (redirectSec <= 0) {
      router.push('/');
      return;
    }
    const t = setTimeout(() => setRedirectSec((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [won, redirectSec, redirectCancelled, router]);

  // Keyboard R to retry
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        onRetry();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRetry]);

  if (won) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-navy/95">
        {/* Single soft flash on win */}
        {motionEnabled && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-yellow/25 animate-[fadeIn_0.5s_ease-out_reverse_forwards]"
          />
        )}

        {/* </> Confetti */}
        {motionEnabled && (
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
            {CONFETTI_ITEMS.map((c) => (
              <span
                key={c.id}
                className="absolute top-0 font-mono text-xs font-bold text-yellow animate-bounce"
                style={{
                  left: c.left,
                  animationDelay: c.delay,
                  animationDuration: c.duration,
                  transform: `translateY(${(c.id % 7) * 12}vh)`,
                }}
              >
                &lt;/&gt;
              </span>
            ))}
          </div>
        )}

        <div className="relative max-w-lg w-full border-2 border-yellow bg-navy p-6 sm:p-8 shadow-hard text-center space-y-5 font-mono">
          <div className="inline-block px-3 py-1 bg-yellow text-navy text-xs font-bold uppercase tracking-widest">
            HYPERSPACE ESCAPED // {targetLy} LY
          </div>
          <h2 className="font-display font-black text-4xl sm:text-6xl text-offwhite tracking-tight">
            GG. Actually enough.
          </h2>
          <p className="text-xs sm:text-sm text-offwhite/85">
            You escaped hyperspace. Reward: the homepage.
          </p>

          {!redirectCancelled ? (
            <div className="text-xs text-yellow font-bold space-y-2">
              <p>Warping to homepage in {redirectSec}s...</p>
              <button
                type="button"
                onClick={() => setRedirectCancelled(true)}
                className="underline text-offwhite/75 hover:text-yellow cursor-pointer min-h-[44px] px-3"
              >
                Stay here
              </button>
            </div>
          ) : (
            <p className="text-xs text-offwhite/70">Auto-redirect cancelled.</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Link
              href="/"
              className="min-h-[44px] px-4 py-2.5 bg-yellow text-navy font-bold uppercase text-xs flex items-center justify-center gap-2 border border-yellow shadow-hard-sm hover:opacity-90"
            >
              <Home className="w-4 h-4" />
              <span>WARP HOME</span>
            </Link>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 py-2.5 bg-navy text-offwhite font-bold uppercase text-xs flex items-center justify-center gap-2 border border-line hover:border-yellow hover:text-yellow cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>PLAY AGAIN</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-navy/88 backdrop-blur-sm">
      <div className="max-w-lg w-full border border-line bg-navy p-6 sm:p-8 shadow-hard text-center space-y-5 font-mono">
        {phase === 'freeze' ? (
          <div className="py-16 text-xs text-yellow uppercase tracking-widest">
            [ SIGNAL LOST ]
          </div>
        ) : (
          <>
            <div>
              <h2 className="font-display font-black text-6xl sm:text-7xl text-offwhite tracking-tight drop-shadow-[6px_6px_0_#FFD23F]">
                GG.
              </h2>
              <p className="mt-3 text-base sm:text-lg text-yellow font-bold min-h-[28px]">
                {typedText}
              </p>
            </div>

            {phase === 'typed' && (
              <div className="space-y-5 animate-fade-in">
                <div className="border border-line bg-[#0c223f] p-4 space-y-2">
                  <div className="flex items-center justify-center gap-3 text-xs">
                    <span className="text-offwhite">
                      Distance: <strong className="text-yellow">{scoreLy} / {targetLy} LY</strong>
                    </span>
                    <span className="text-offwhite/40">|</span>
                    <span className="text-offwhite/80">
                      Best: <strong className="text-yellow">{bestLy} LY</strong>
                    </span>
                    {isNewBest && (
                      <span className="px-2 py-0.5 bg-yellow text-navy text-[10px] font-bold uppercase">
                        NEW BEST
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-offwhite/80 italic">
                    &quot;{getRoast(scoreLy)}&quot;
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={onRetry}
                    className="min-h-[44px] px-4 py-2.5 bg-yellow text-navy font-bold uppercase text-xs flex items-center justify-center gap-2 border border-yellow shadow-hard-sm hover:translate-x-[1px] hover:translate-y-[1px] transition-transform cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>[ RETRY (R) ]</span>
                  </button>
                  <Link
                    href="/"
                    className="min-h-[44px] px-4 py-2.5 bg-[#0c223f] text-offwhite font-bold uppercase text-xs flex items-center justify-center gap-2 border border-line hover:border-yellow hover:text-yellow shadow-hard-sm transition-colors"
                  >
                    <Home className="w-4 h-4" />
                    <span>[ WARP HOME ]</span>
                  </Link>
                  <Link
                    href="/register"
                    className="min-h-[44px] px-4 py-2.5 bg-[#0c223f] text-offwhite font-bold uppercase text-xs flex items-center justify-center gap-2 border border-line hover:border-yellow hover:text-yellow shadow-hard-sm transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>[ REGISTER INSTEAD ]</span>
                  </Link>
                  <Link
                    href="/find-registration"
                    className="min-h-[44px] px-4 py-2.5 bg-[#0c223f] text-offwhite font-bold uppercase text-xs flex items-center justify-center gap-2 border border-line hover:border-yellow hover:text-yellow shadow-hard-sm transition-colors"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>[ FIND MY TICKET ]</span>
                  </Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
