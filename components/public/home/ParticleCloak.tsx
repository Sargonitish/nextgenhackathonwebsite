'use client';

import { useEffect, useRef } from 'react';

interface Particle {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface ParticleCloakProps {
  dotColor?: string;
  dotOpacity?: number;
  staticOpacity?: number;
}

export default function ParticleCloak({
  dotColor = '17, 24, 39',
  dotOpacity = 0.28,
  staticOpacity,
}: ParticleCloakProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: Particle[] = [];

    // Pointer state
    let pointerActive = false;
    let isTouchDevice = isCoarsePointer;
    let targetX = w * 0.5;
    let targetY = h * 0.5;
    let px = targetX;
    let py = targetY;

    const buildGrid = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const step = Math.max(9, Math.min(w, h) / 22);
      const next: Particle[] = [];
      const offsetX = ((w % step) * 0.5) || step * 0.5;
      const offsetY = ((h % step) * 0.5) || step * 0.5;

      for (let y = offsetY; y < h; y += step) {
        for (let x = offsetX; x < w; x += step) {
          // Deterministic radius in 1.0 - 2.6px
          const seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233));
          const r = 1.0 + (seed % 1) * 1.6;
          next.push({
            homeX: x,
            homeY: y,
            x,
            y,
            vx: 0,
            vy: 0,
            r,
          });
        }
      }
      particles = next;
    };

    const resolvedStaticOpacity =
      staticOpacity ?? Math.max(0.12, dotOpacity * 0.7);

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.fillStyle = `rgba(${dotColor}, ${resolvedStaticOpacity.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.homeX, p.homeY, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    buildGrid();

    if (prefersReducedMotion || isCoarsePointer) {
      drawStaticFrame();
      const onResize = () => {
        buildGrid();
        drawStaticFrame();
      };
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        isTouchDevice = true;
        isPaused = true;
        cancelAnimationFrame(rafId);
        drawStaticFrame();
        return;
      }
      if (isTouchDevice) return;
      pointerActive = true;
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const handlePointerLeave = () => {
      pointerActive = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);
    window.addEventListener('resize', buildGrid);

    let rafId = 0;
    let t = 0;
    let isPaused = document.hidden;

    const tick = () => {
      if (isPaused) return;
      t += 0.016;

      // Idle or touch-permanent slow Lissajous drift
      if (!pointerActive || isTouchDevice) {
        targetX = w * (0.5 + 0.34 * Math.sin(t * 0.65));
        targetY = h * (0.5 + 0.28 * Math.sin(t * 1.05 + 1.2));
      }

      // Eased pointer (lerp at 0.16)
      px += (targetX - px) * 0.16;
      py += (targetY - py) * 0.16;

      const R = 0.34 * Math.min(w, h);
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - px;
        const dy = p.y - py;
        const d = Math.hypot(dx, dy);

        if (d < R && d > 0.001) {
          const f = Math.pow(1 - d / R, 2) * 3.4;
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        } else if (d <= 0.001) {
          p.vx += 3.4;
        }

        // Spring home & damp
        p.vx += (p.homeX - p.x) * 0.024;
        p.vy += (p.homeY - p.y) * 0.024;
        p.vx *= 0.86;
        p.vy *= 0.86;

        // Integrate
        p.x += p.vx;
        p.y += p.vy;

        const distFromHome = Math.hypot(p.x - p.homeX, p.y - p.homeY);
        const alpha = Math.max(0, 0.72 - distFromHome / 70);
        if (alpha <= 0.01) continue;

        ctx.fillStyle = `rgba(${dotColor}, ${(alpha * dotOpacity).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (!isPaused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      window.removeEventListener('resize', buildGrid);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [dotColor, dotOpacity, staticOpacity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
