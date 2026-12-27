'use client';

export type ScanFeedbackKind = 'success' | 'warning' | 'error';

/**
 * Plays an optional Web Audio chime + mobile haptic vibration for fast check-in queues.
 * Safely no-ops if muted, blocked by browser policy, or unsupported.
 */
export function playScanFeedback(kind: ScanFeedbackKind, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'success') {
        navigator.vibrate(80);
      } else if (kind === 'warning') {
        navigator.vibrate([60, 50, 60]);
      } else {
        navigator.vibrate([120, 60, 120]);
      }
    }
  } catch {
    // Ignore vibration errors on unsupported devices
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number, type: OscillatorType) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'success') {
      playTone(880, 0, 0.11, 'sine');
      playTone(1174.66, 0.1, 0.16, 'sine');
    } else if (kind === 'warning') {
      playTone(440, 0, 0.1, 'triangle');
      playTone(440, 0.13, 0.1, 'triangle');
    } else {
      playTone(220, 0, 0.24, 'sawtooth');
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore autoplay or AudioContext restrictions
  }
}
