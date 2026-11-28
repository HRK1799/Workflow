// Voice effects on the learner's own take, computed on the device: change the speed without changing the pitch
// (WSOLA time stretching), and the pitch without changing the speed (stretch, then resample). Mono Float32 samples.

function hann(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
}

/**
 * Time-stretch by `factor` (2 = twice as long, 0.5 = half as long) keeping the pitch: WSOLA, which picks each next
 * frame within ±tolerance of its nominal place where it best continues the previous one.
 */
export function timeStretch(x, factor, sampleRate = 48000) {
  if (factor === 1 || x.length === 0) return Float32Array.from(x);
  const N = 2 ** Math.round(Math.log2(sampleRate * 0.04)); // ~40 ms frames
  const hopOut = N / 2;
  const hopIn = hopOut / factor;
  const tol = N / 4;
  const overlap = N - hopOut;
  const win = hann(N);
  const outLen = Math.ceil(x.length * factor);
  const out = new Float32Array(outLen + N);
  const norm = new Float32Array(outLen + N);
  const at = (i) => (i >= 0 && i < x.length ? x[i] : 0);
  let prev = 0;
  for (let k = 0; ; k++) {
    const outPos = k * hopOut;
    if (outPos >= outLen) break;
    const nominal = Math.round(k * hopIn);
    let best = nominal;
    if (k > 0) {
      const target = prev + hopOut; // the natural continuation of the previous frame
      let bestCorr = -Infinity;
      for (let d = -tol; d <= tol; d += 2) {
        const cand = nominal + d;
        if (cand < 0) continue;
        let c = 0;
        for (let j = 0; j < overlap; j += 4) c += at(cand + j) * at(target + j);
        if (c > bestCorr) { bestCorr = c; best = cand; }
      }
    }
    for (let j = 0; j < N; j++) {
      out[outPos + j] += win[j] * at(best + j);
      norm[outPos + j] += win[j];
    }
    prev = best;
  }
  const y = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) y[i] = norm[i] > 1e-3 ? out[i] / norm[i] : 0;
  return y;
}

/** Resample by `ratio` with linear interpolation: ratio 2 plays twice as fast (half as long, an octave up). */
export function resample(x, ratio) {
  const n = Math.floor(x.length / ratio);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const j = Math.floor(p);
    const f = p - j;
    y[i] = (x[j] ?? 0) * (1 - f) + (x[j + 1] ?? x[j] ?? 0) * f;
  }
  return y;
}

/** Change the pitch by `semitones` and keep the length. */
export function pitchShift(x, semitones, sampleRate = 48000) {
  if (semitones === 0) return Float32Array.from(x);
  const r = 2 ** (semitones / 12);
  return resample(timeStretch(x, r, sampleRate), r);
}

/** Play `speed` times as fast (0.75 = slower) and keep the pitch. */
export function changeSpeed(x, speed, sampleRate = 48000) {
  return timeStretch(x, 1 / speed, sampleRate);
}

/**
 * Pitch and speed together: `semitones` up or down (keeping the speed) and `speed` times as fast (keeping the
 * pitch). One stretch and one resample, so the two do not add their artifacts twice.
 */
export function modifyVoice(x, { semitones = 0, speed = 1 } = {}, sampleRate = 48000) {
  if (semitones === 0 && speed === 1) return Float32Array.from(x);
  const r = 2 ** (semitones / 12);
  const stretched = timeStretch(x, r / speed, sampleRate);
  return r === 1 ? stretched : resample(stretched, r);
}

/** Ready-made voices for the voice changer: pitch in semitones, speed, echo 0 to 1. */
export const PRESETS = {
  original: { label: 'Original', semitones: 0, speed: 1, echo: 0 },
  deep: { label: 'Deep', semitones: -4, speed: 1, echo: 0 },
  high: { label: 'High', semitones: 4, speed: 1, echo: 0 },
  child: { label: 'Child', semitones: 7, speed: 1.05, echo: 0 },
  giant: { label: 'Giant', semitones: -8, speed: 0.9, echo: 0.2 },
  masjid: { label: 'Masjid', semitones: -1, speed: 1, echo: 0.6 },
  slow: { label: 'Slow practice', semitones: 0, speed: 0.75, echo: 0 },
};

/** The effects the app offers. `echo` is applied while playing (a reverb), not to the samples. */
export const EFFECTS = {
  normal: { label: 'Normal' },
  deeper: { label: 'Deeper voice', semitones: -4 },
  higher: { label: 'Higher voice', semitones: 4 },
  slower: { label: 'Slower (0.75×)', speed: 0.75 },
  faster: { label: 'Faster (1.25×)', speed: 1.25 },
  echo: { label: 'Masjid echo', echo: true },
};

/** The samples for an effect (echo leaves them as they are). */
export function applyEffect(x, effect, sampleRate) {
  const e = EFFECTS[effect] ?? EFFECTS.normal;
  if (e.semitones) return pitchShift(x, e.semitones, sampleRate);
  if (e.speed) return changeSpeed(x, e.speed, sampleRate);
  return x;
}

/** A reverb impulse: decaying noise, two channels, for a large hall. */
export function hallImpulse(context, seconds = 2.8, decay = 3) {
  const n = Math.floor(context.sampleRate * seconds);
  const buf = context.createBuffer(2, n, context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay;
  }
  return buf;
}
