// Soft sounds for the Dhikr counter, made on the phone with Web Audio (no sound files): each picture has its own
// gentle sound (a wooden bead click, a water drop for the fish, a soft knock on the stone, wind chimes for the
// tree, ...), on notes of a pentatonic scale so repeated taps make a calm melody, with a light room echo. A short
// chord when a part or the whole count is finished.
//
// Phones only let a page start sound from a tap they count as the person's own (a click or the end of a touch, not
// the start of a press), so the sound is woken up (unlock) when the counter opens and when sound is turned on; after
// that every press plays at once.

const PENTA = [0, 2, 4, 7, 9]; // semitones of a major pentatonic scale
const hz = (base, step) => base * 2 ** ((PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

let ctx = null, master = null, wet = null;

function audio() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume?.().catch(() => {}); return ctx; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.gain.value = 0.95;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  // A soft room: a short reverb made from decaying noise.
  const len = Math.round(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  const conv = ctx.createConvolver(); conv.buffer = ir;
  wet = ctx.createGain(); wet.gain.value = 0.3;
  wet.connect(conv).connect(master);
  return ctx;
}

/** A tone: sine by default, with an attack, an exponential fade, and an optional glide to another pitch. */
function tone(f, { type = 'sine', at = 0, attack = 0.005, decay = 0.4, gain = 0.2, glide = 0, echo = 1 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + Math.min(decay, 0.12));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  o.connect(g); g.connect(master); if (echo) { const e = ctx.createGain(); e.gain.value = echo; g.connect(e).connect(wet); }
  o.start(t); o.stop(t + attack + decay + 0.05);
}

let noiseBuf = null;
/** Filtered noise: for wood, water, wind and leaves. */
function noise({ at = 0, dur = 0.1, type = 'bandpass', f = 1000, to = 0, q = 1, gain = 0.15, attack = 0.003, echo = 0.6 } = {}) {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g); g.connect(master); if (echo) { const e = ctx.createGain(); e.gain.value = echo; g.connect(e).connect(wet); }
  s.start(t); s.stop(t + dur + 0.05);
}
/** A bell: a few partials that fade at different speeds. ratios: the partials, for a glass, metal or wood bell. */
function bell(f, { at = 0, decay = 1.2, gain = 0.12, ratios = [1, 2.0, 3.0] } = {}) {
  ratios.forEach((r, i) => tone(f * r, { at, decay: decay / (1 + i * 0.6), gain: gain / (1 + i * 1.5), attack: 0.004, echo: 1 }));
}

// Each picture's sound for one count. n: the count, so the notes move through the scale.
const TAP = {
  beads: (n) => { noise({ type: 'bandpass', f: 2400, q: 5, dur: 0.05, gain: 0.6, echo: 0.3 }); tone(hz(880, n % 5), { type: 'triangle', decay: 0.09, gain: 0.16, echo: 0.3 }); },
  fish: (n) => { tone(hz(330, n % 5), { glide: hz(330, n % 5) * 2.2, decay: 0.14, gain: 0.18 }); tone(hz(330, (n + 2) % 5) * 1.5, { at: 0.09, glide: 1400, decay: 0.08, gain: 0.07 }); },
  stone: () => { tone(140, { glide: 70, decay: 0.22, gain: 0.32, echo: 0.5 }); noise({ type: 'lowpass', f: 1400, dur: 0.12, gain: 0.22 }); },
  garden: (n) => bell(hz(880, n * 3), { decay: 1.6, gain: 0.09, ratios: [1, 2.76, 5.4] }),
  lanterns: (n) => { bell(hz(440, n * 2), { decay: 1.8, gain: 0.1, ratios: [1, 2, 3] }); noise({ type: 'bandpass', f: 500, to: 1500, q: 0.8, dur: 0.5, gain: 0.04 }); },
  stars: (n) => { bell(hz(1320, n), { decay: 0.9, gain: 0.07, ratios: [1, 2.4] }); bell(hz(1320, n + 2), { at: 0.08, decay: 0.7, gain: 0.05, ratios: [1, 2.4] }); },
  cool: (n) => { tone(hz(700, n % 5), { glide: 1500, decay: 0.12, gain: 0.2 }); tone(500, { at: 0.07, glide: 900, decay: 0.1, gain: 0.06 }); },
  light: (n) => { tone(hz(262, n), { attack: 0.04, decay: 1.2, gain: 0.12 }); tone(hz(262, n + 2) * 2, { attack: 0.05, decay: 1, gain: 0.05 }); },
  relief: () => noise({ type: 'bandpass', f: 400, to: 1800, q: 0.7, dur: 0.7, gain: 0.14, attack: 0.12 }),
  calm: (n) => { tone(hz(392, n % 5), { glide: hz(392, n % 5) * 0.6, decay: 0.3, gain: 0.16 }); bell(hz(196, n), { at: 0.05, decay: 2, gain: 0.05, ratios: [1, 2] }); },
  forgive: () => { noise({ type: 'highpass', f: 1800, dur: 0.28, gain: 0.12 }); [0.06, 0.12, 0.2].forEach((at, i) => tone(500 + i * 220, { at, glide: 1200 + i * 200, decay: 0.07, gain: 0.06 })); },
  mend: (n) => bell(hz(660, n * 2), { decay: 1.6, gain: 0.08, ratios: [1, 2.4, 3.9, 5.2] }),
  scale: (n) => bell(hz(1760, n), { decay: 0.35, gain: 0.08, ratios: [1, 2.7] }),
  treasure: () => { bell(2640, { decay: 0.35, gain: 0.07, ratios: [1, 1.5] }); bell(3300, { at: 0.07, decay: 0.3, gain: 0.05, ratios: [1, 1.5] }); },
  shield: () => { tone(95, { glide: 60, decay: 0.2, gain: 0.3, echo: 0.4 }); noise({ type: 'lowpass', f: 500, dur: 0.12, gain: 0.18 }); },
  provision: () => noise({ type: 'bandpass', f: 3200, q: 0.9, dur: 0.22, gain: 0.08, attack: 0.03 }),
};

/**
 * Wakes the sound up. Call it from a click (or the end of a touch): it starts the audio there and plays a moment of
 * silence, which is what iPhones and Android phones need before a page may make sound. On iPhones it also asks for
 * sound that plays while the ring switch is on silent, since the reciter turned sound on in the app.
 */
export function unlock() {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    if (!audio()) return;
    const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* no sound on this browser */ }
}
/** Whether the sound is ready to play now. */
export const ready = () => ctx?.state === 'running';

/**
 * Plays the sound for a count. scene: the picture's id. kind: 'tap', 'step' (a part finished), 'done' (the whole
 * count finished) or 'round' (counting freely, the picture starts again). n: the count.
 */
export function play(scene, kind, n = 0) {
  try {
    if (!audio()) return;
    if (kind === 'done') {
      [0, 2, 4, 5, 7].forEach((s, i) => bell(hz(392, s), { at: i * 0.13, decay: 2.2, gain: 0.09, ratios: [1, 2, 3] }));
      return;
    }
    if (kind === 'step' || kind === 'round') {
      [0, 2, 4].forEach((s, i) => bell(hz(523, s), { at: i * 0.11, decay: 1.4, gain: 0.08 }));
      return;
    }
    (TAP[scene] || TAP.beads)(n);
  } catch { /* no sound on this browser */ }
}
