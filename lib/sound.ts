'use client';

/** Tiny synthesized sound effects (no audio files needed). */

let ctx: AudioContext | null = null;
let muted: boolean | null = null;

export function isMuted(): boolean {
  if (muted === null) {
    muted = typeof window !== 'undefined' && window.localStorage.getItem('pick:muted') === '1';
  }
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    window.localStorage.setItem('pick:muted', value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || isMuted()) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, slideTo?: number) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(start: number, dur: number, gain = 0.1, filterFreq = 2000) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + start;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  pop() {
    tone(420, 0, 0.12, 'sine', 0.2, 900);
    tone(1200, 0.04, 0.08, 'triangle', 0.06);
  },
  paper() {
    noise(0, 0.16, 0.18, 3200);
    noise(0.07, 0.12, 0.1, 5200);
  },
  thud() {
    tone(160, 0, 0.18, 'sine', 0.25, 80);
    noise(0, 0.06, 0.08, 900);
  },
  rattle(duration = 2.4) {
    for (let t = 0; t < duration; t += 0.09 + Math.random() * 0.05) {
      noise(t, 0.05, 0.06 + Math.random() * 0.06, 1500 + Math.random() * 3000);
      if (Math.random() < 0.25) tone(2200 + Math.random() * 1500, t, 0.05, 'sine', 0.025);
    }
  },
  chime() {
    [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.09, 0.45, 'triangle', 0.1));
  },
  sparkle() {
    [1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.06, 0.25, 'sine', 0.05));
  },
};
