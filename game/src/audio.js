// Procedural sound, started on the first click: a thud for the axe, a chime for a finished roof, a
// low knock for a placement refused. No files, no network — two oscillators and a gain envelope.
let ctx = null;
let master = null;
let lastChop = 0;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = value ? 0 : 0.5;
}

function tone({ freq = 220, to = null, dur = 0.12, type = 'sine', gain = 0.08, delay = 0 }) {
  if (!ctx || muted) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + dur);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(gain, now + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(env);
  env.connect(master);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noise(dur = 0.08, gain = 0.05, filterFreq = 900) {
  if (!ctx || muted) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start();
}

export function playChop() {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastChop < 0.16) return;
  lastChop = now;
  noise(0.09, 0.05, 720);
  tone({ freq: 150, to: 70, dur: 0.09, type: 'triangle', gain: 0.05 });
}

export function playBuild() {
  tone({ freq: 190, to: 90, dur: 0.07, type: 'square', gain: 0.028 });
}

export function playPlace() {
  tone({ freq: 420, dur: 0.1, type: 'sine', gain: 0.05 });
  tone({ freq: 630, dur: 0.16, type: 'sine', gain: 0.04, delay: 0.06 });
}

export function playChime() {
  tone({ freq: 523, dur: 0.22, type: 'sine', gain: 0.055 });
  tone({ freq: 784, dur: 0.3, type: 'sine', gain: 0.045, delay: 0.09 });
  tone({ freq: 1046, dur: 0.4, type: 'sine', gain: 0.03, delay: 0.18 });
}

export function playSelect() {
  tone({ freq: 660, dur: 0.06, type: 'sine', gain: 0.04 });
}

export function playOrder() {
  tone({ freq: 520, to: 700, dur: 0.1, type: 'sine', gain: 0.04 });
}

export function playError() {
  tone({ freq: 160, to: 120, dur: 0.16, type: 'sawtooth', gain: 0.035 });
}

export function playDawn() {
  tone({ freq: 392, dur: 0.5, type: 'sine', gain: 0.04 });
  tone({ freq: 587, dur: 0.7, type: 'sine', gain: 0.03, delay: 0.12 });
}

export function playDeath() {
  tone({ freq: 220, to: 110, dur: 0.9, type: 'triangle', gain: 0.05 });
}
