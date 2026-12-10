'use client';

let audioCtx: AudioContext | null = null;
let soundEnabled = false;

const SOUND_STORAGE_KEY = 'hackx404_sound';

export function loadSoundPreference(): boolean {
  try {
    const val = localStorage.getItem(SOUND_STORAGE_KEY);
    soundEnabled = val === 'on';
  } catch {
    soundEnabled = false;
  }
  return soundEnabled;
}

export function setSoundPreference(enabled: boolean): void {
  soundEnabled = enabled;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {}
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = 'square',
  gainPeak = 0.08
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {}
}

export function playWarpStart() {
  tone(140, 680, 0.28, 'sawtooth', 0.07);
}

export function playCollectToken() {
  tone(520, 980, 0.1, 'square', 0.06);
}

export function playCollectShield() {
  tone(440, 660, 0.12, 'triangle', 0.08);
  setTimeout(() => tone(660, 880, 0.14, 'triangle', 0.08), 80);
}

export function playHit() {
  tone(180, 48, 0.22, 'sawtooth', 0.12);
}

export function playEventTrigger() {
  tone(320, 190, 0.14, 'square', 0.06);
}

export function playGameOver() {
  tone(280, 75, 0.42, 'sawtooth', 0.1);
}

export function playWin() {
  tone(440, 880, 0.18, 'triangle', 0.09);
  setTimeout(() => tone(660, 1320, 0.25, 'triangle', 0.09), 120);
}
