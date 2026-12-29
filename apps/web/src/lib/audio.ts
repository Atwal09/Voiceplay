/**
 * Tiny WebAudio synthesiser for UI/gift sound effects – no audio files needed.
 * A single AudioContext is created lazily after the first user gesture.
 */
let ctx: AudioContext | null = null;
let muted = false;

export function setSfxMuted(value: boolean) {
  muted = value;
}

export function isSfxMuted() {
  return muted;
}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensureCtx();
}

export function getAudioContext() {
  return ensureCtx();
}

type Tone = { freq: number; start: number; dur: number; type?: OscillatorType; gain?: number; slide?: number };

function playTones(tones: Tone[], master = 0.18) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime;
  for (const t of tones) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = t.type ?? 'sine';
    const start = now + t.start;
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, t.freq + t.slide), start + t.dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(t.gain ?? 0.2, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(g).connect(c.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.05);
  }
  void master;
}

function noise(dur: number, start = 0, gain = 0.15, filterFreq = 2400) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(c.currentTime + start);
}

export const sfx = {
  tap() {
    playTones([{ freq: 620, start: 0, dur: 0.06, type: 'triangle', gain: 0.08 }]);
  },
  pop() {
    playTones([{ freq: 420, start: 0, dur: 0.09, type: 'sine', gain: 0.16, slide: 380 }]);
  },
  toggle() {
    playTones([{ freq: 520, start: 0, dur: 0.05, type: 'triangle', gain: 0.1 }]);
  },
  success() {
    playTones([
      { freq: 523.25, start: 0, dur: 0.12, gain: 0.14 },
      { freq: 659.25, start: 0.1, dur: 0.12, gain: 0.14 },
      { freq: 783.99, start: 0.2, dur: 0.22, gain: 0.16 },
    ]);
  },
  error() {
    playTones([
      { freq: 220, start: 0, dur: 0.14, type: 'sawtooth', gain: 0.08 },
      { freq: 185, start: 0.14, dur: 0.2, type: 'sawtooth', gain: 0.08 },
    ]);
  },
  coin() {
    playTones([
      { freq: 988, start: 0, dur: 0.08, type: 'square', gain: 0.07 },
      { freq: 1319, start: 0.07, dur: 0.22, type: 'square', gain: 0.07 },
    ]);
  },
  gem() {
    playTones([
      { freq: 1568, start: 0, dur: 0.1, gain: 0.1 },
      { freq: 2093, start: 0.08, dur: 0.26, gain: 0.1 },
    ]);
  },
  levelUp() {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    playTones(notes.map((f, i) => ({ freq: f, start: i * 0.09, dur: 0.3, gain: 0.13 })));
    playTones([{ freq: 1046.5, start: 0.5, dur: 0.8, gain: 0.1 }]);
  },
  whoosh() {
    noise(0.35, 0, 0.12, 1200);
  },
  giftSmall() {
    playTones([
      { freq: 880, start: 0, dur: 0.08, gain: 0.12 },
      { freq: 1174.66, start: 0.08, dur: 0.1, gain: 0.12 },
      { freq: 1567.98, start: 0.16, dur: 0.18, gain: 0.12 },
    ]);
  },
  giftBig() {
    // riser → burst → shimmer
    playTones([{ freq: 180, start: 0, dur: 0.9, type: 'sawtooth', gain: 0.06, slide: 720 }]);
    noise(0.5, 0.9, 0.22, 3200);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    playTones(notes.map((f, i) => ({ freq: f, start: 0.95 + i * 0.07, dur: 0.45, gain: 0.12 })));
    playTones([{ freq: 2093, start: 1.5, dur: 1.1, gain: 0.07 }]);
  },
  tick() {
    playTones([{ freq: 1400, start: 0, dur: 0.03, type: 'square', gain: 0.05 }]);
  },
  spinWin() {
    playTones([
      { freq: 784, start: 0, dur: 0.15, gain: 0.14 },
      { freq: 1046.5, start: 0.14, dur: 0.15, gain: 0.14 },
      { freq: 1318.5, start: 0.28, dur: 0.4, gain: 0.14 },
    ]);
  },
  message() {
    playTones([{ freq: 880, start: 0, dur: 0.07, gain: 0.1 }, { freq: 1174, start: 0.08, dur: 0.12, gain: 0.1 }]);
  },
  micOn() {
    playTones([{ freq: 440, start: 0, dur: 0.08, gain: 0.1, slide: 200 }]);
  },
  micOff() {
    playTones([{ freq: 640, start: 0, dur: 0.1, gain: 0.1, slide: -260 }]);
  },
  join() {
    playTones([{ freq: 392, start: 0, dur: 0.1, gain: 0.08 }, { freq: 587.33, start: 0.1, dur: 0.16, gain: 0.08 }]);
  },
};
