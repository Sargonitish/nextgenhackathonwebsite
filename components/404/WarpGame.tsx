'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Heart, Shield, RefreshCw } from 'lucide-react';
import {
  WarpEngine,
  CONFIG,
  ChaosEventType,
  HudSnapshot,
} from './warpEngine';
import {
  playWarpStart,
  playCollectToken,
  playCollectShield,
  playHit,
  playEventTrigger,
  playGameOver,
  playWin,
} from './sound';
import GameOver from './GameOver';

const BEST_STORAGE_KEY = 'hackx404_best';

function readBestScore(): number {
  try {
    const val = Number(localStorage.getItem(BEST_STORAGE_KEY) || 0);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number) {
  try {
    localStorage.setItem(BEST_STORAGE_KEY, String(score));
  } catch {}
}

interface WarpGameProps {
  motionEnabled: boolean;
  debugEvent?: ChaosEventType | null;
  targetLy?: number;
}

export default function WarpGame({
  motionEnabled,
  debugEvent = null,
  targetLy = CONFIG.TARGET_LY,
}: WarpGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<WarpEngine | null>(null);
  const motionEnabledRef = useRef(motionEnabled);
  const startLoopRef = useRef<(() => void) | null>(null);
  const [bestLy, setBestLy] = useState<number>(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>({
    distanceLy: 0,
    targetLy,
    warpSpeed: 1.0,
    lives: CONFIG.MAX_LIVES,
    hasShield: false,
    activeEvents: [],
    bannerText: null,
    bannerSubtext: null,
    hitMessage: null,
    damageFlash: 0,
    lagFrozen: false,
    gravityInverted: false,
    darkModeInverted: false,
    status: 'playing',
  });

  useEffect(() => {
    setBestLy(readBestScore());
  }, []);

  const startNewRun = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setIsNewBest(false);
    engine.targetLy = targetLy;
    engine.motionEnabled = motionEnabledRef.current;
    engine.reset(debugEvent);
    setHud(engine.getHud());
    playWarpStart();
    startLoopRef.current?.();
  }, [debugEvent, targetLy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new WarpEngine(
      {
        onCollectToken: () => playCollectToken(),
        onCollectShield: () => playCollectShield(),
        onHit: () => playHit(),
        onEvent: () => playEventTrigger(),
        onGameOver: (finalLy, won) => {
          if (won) playWin();
          else playGameOver();
          const currentBest = readBestScore();
          if (finalLy > currentBest) {
            saveBestScore(finalLy);
            setBestLy(finalLy);
            setIsNewBest(true);
          }
        },
      },
      targetLy
    );
    engine.motionEnabled = motionEnabledRef.current;
    engineRef.current = engine;

    let rafId = 0;
    let running = false;
    let lastTime = performance.now();
    let hudTick = 0;
    let paused = document.hidden;

    const handleResize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.resize(w, h);
      if (!running) {
        engine.render(ctx);
      }
    };

    handleResize();
    engine.reset(debugEvent);
    setHud(engine.getHud());
    playWarpStart();

    window.addEventListener('resize', handleResize);

    // Keyboard controls (Arrows + WASD)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') engine.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') engine.keys.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') engine.keys.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') engine.keys.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') engine.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') engine.keys.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') engine.keys.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') engine.keys.down = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const frame = (now: number) => {
      if (!running) return;
      if (paused) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (engine.status === 'playing') {
        engine.update(dt);
      }
      engine.render(ctx);

      if (engine.status !== 'playing') {
        running = false;
        rafId = 0;
        setHud(engine.getHud());
        return;
      }

      hudTick += dt;
      if (hudTick >= 0.08) {
        hudTick = 0;
        setHud(engine.getHud());
      }

      rafId = requestAnimationFrame(frame);
    };

    const startLoop = () => {
      if (running) return;
      running = true;
      lastTime = performance.now();
      hudTick = 0;
      rafId = requestAnimationFrame(frame);
    };

    startLoopRef.current = startLoop;
    startLoop();

    return () => {
      running = false;
      startLoopRef.current = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [debugEvent, targetLy]);

  useEffect(() => {
    motionEnabledRef.current = motionEnabled;
    if (engineRef.current) {
      engineRef.current.motionEnabled = motionEnabled;
    }
  }, [motionEnabled]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!engineRef.current || engineRef.current.status !== 'playing') return;
    engineRef.current.pointerTargetX = e.clientX;
    engineRef.current.pointerTargetY = e.clientY;
  };

  return (
    <div className="fixed inset-0 z-10 overflow-hidden select-none">
      {/* Rotatable Playfield (GRAVITY.EXE flips 180deg, while fixed HOME button outside stays upright) */}
      <div
        className={`w-full h-full transition-transform duration-300 ${
          hud.gravityInverted && motionEnabled ? 'rotate-180' : ''
        }`}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          className="block w-full h-full touch-none cursor-crosshair"
        />
      </div>

      {/* Edge-only Red Damage Vignette (no full-screen strobe) */}
      {hud.damageFlash > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            boxShadow: `inset 0 0 90px rgba(255, 77, 77, ${Math.min(0.8, hud.damageFlash * 0.8)})`,
          }}
        />
      )}

      {/* LAG_SPIKE Spinner Overlay */}
      {hud.lagFrozen && hud.status === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-navy/40">
          <div className="border border-yellow bg-navy px-4 py-3 font-mono text-xs text-yellow flex items-center gap-2 shadow-hard-sm">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>LAG SPIKE: Waiting for main thread...</span>
          </div>
        </div>
      )}

      {/* Top-Right HUD (leaves top-left clear for fixed HOME button) */}
      <div className="pointer-events-none fixed top-3 right-3 z-30 font-mono text-xs flex flex-col items-end gap-1.5">
        <div className="border border-line bg-navy/90 px-3 py-2 flex flex-wrap items-center justify-end gap-3 shadow-hard-sm">
          <span className="text-yellow font-bold">
            LY {String(hud.distanceLy).padStart(3, '0')}/{hud.targetLy}
          </span>
          <span className="text-offwhite/80">WARP {hud.warpSpeed.toFixed(1)}x</span>
          <span className="inline-flex items-center gap-1" aria-label={`Lives: ${hud.lives}`}>
            {Array.from({ length: CONFIG.MAX_LIVES }, (_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${
                  i < hud.lives ? 'text-yellow fill-yellow' : 'text-offwhite/25'
                }`}
              />
            ))}
          </span>
          {hud.hasShield && (
            <span className="inline-flex items-center gap-1 text-offwhite bg-white/10 px-1.5 py-0.5 text-[10px]">
              <Shield className="w-3 h-3 text-yellow" /> SHIELD
            </span>
          )}
          <span className="text-offwhite/65 hidden sm:inline">BEST: {bestLy} LY</span>
        </div>
        <span className="text-[10px] text-offwhite/65 bg-navy/80 px-2 py-0.5">
          Lost? Press H to go home.
        </span>
      </div>

      {/* Chaos Event Banner */}
      {hud.bannerText && hud.status === 'playing' && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 max-w-md w-[90%] text-center">
          <div className="border-2 border-yellow bg-navy px-5 py-3 shadow-hard font-mono">
            <div className="text-sm sm:text-base font-bold text-yellow uppercase tracking-wider">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="text-[11px] text-offwhite/90 mt-0.5">{hud.bannerSubtext}</div>
            )}
          </div>
        </div>
      )}

      {/* Hit Console Toast */}
      {hud.hitMessage && hud.status === 'playing' && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 -translate-x-1/2 z-30 max-w-md w-[92%] text-center">
          <div className="border border-[#FF4D4D] bg-navy/95 px-4 py-2 font-mono text-xs text-[#FF4D4D]">
            &gt; {hud.hitMessage}
          </div>
        </div>
      )}

      {/* Screen-reader announcement */}
      <div className="sr-only" aria-live="polite">
        {hud.status !== 'playing'
          ? `Game over. Score ${hud.distanceLy} lightyears.`
          : ''}
      </div>

      {/* Game Over / Win Overlay */}
      {hud.status !== 'playing' && (
        <GameOver
          scoreLy={hud.distanceLy}
          bestLy={bestLy}
          isNewBest={isNewBest}
          won={hud.status === 'won'}
          targetLy={hud.targetLy}
          motionEnabled={motionEnabled}
          onRetry={startNewRun}
        />
      )}
    </div>
  );
}
