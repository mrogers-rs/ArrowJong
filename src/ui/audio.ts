/** Tiny synthesised sound effects: no audio files, so nothing to download. */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

/** iOS only lets audio start inside a user gesture, so call this from the first tap. */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, slideTo?: number): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function clack(start = 0, pitch = 1): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const len = Math.floor(ctx.sampleRate * 0.05);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 2200 * pitch;
  f.Q.value = 3;
  const g = ctx.createGain();
  g.gain.value = 0.5;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

// A major pentatonic scale: every combo note sounds good with the last.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export const sfx = {
  tap() {
    if (enabled) clack(0, 1.2);
  },
  bump() {
    if (enabled) clack(0, 0.7);
  },
  denied() {
    if (!enabled) return;
    tone(180, 0, 0.12, 'square', 0.04);
    tone(150, 0.07, 0.12, 'square', 0.04);
  },
  match(combo: number) {
    if (!enabled) return;
    const n = PENTA[Math.min(combo, PENTA.length - 1)];
    tone(n, 0, 0.35, 'sine', 0.18);
    tone(n * 1.5, 0.05, 0.3, 'triangle', 0.06);
    clack(0, 1.6);
  },
  tray() {
    if (enabled) clack(0, 0.9);
  },
  unlock() {
    if (!enabled) return;
    tone(1400, 0, 0.08, 'triangle', 0.08);
    tone(2100, 0.05, 0.12, 'triangle', 0.06);
  },
  win() {
    if (!enabled) return;
    [0, 2, 4, 5, 7].forEach((k, i) => tone(PENTA[k], i * 0.09, 0.5, 'sine', 0.15));
  },
  lose() {
    if (!enabled) return;
    tone(330, 0, 0.4, 'sine', 0.12, 220);
    tone(262, 0.2, 0.6, 'sine', 0.1, 175);
  },
  hint() {
    if (enabled) tone(988, 0, 0.25, 'sine', 0.1, 1318);
  },
};
