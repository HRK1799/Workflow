// The feedback engine, built exactly as Quran Lab documents it (https://sdk.quranlab.ai/docs/engine, steps 1-14),
// and proven by the published engine vectors in test/engine.test.js. It reads the whole take's heads after the take
// has ended, the loaded model's calibration (never thresholds of our own), the ayah's expected units and the set
// (`strict` by default). It returns what the model heard against what the ayah has; it is never a religious ruling.

const NEG = -Infinity;
const BLANK = 0;
const BAR = 1;
const CONSONANT = (id) => id >= 2 && id <= 29;
const CONS_OR_NASAL = (id) => id >= 2 && id <= 30;
const VOWEL = (id) => id >= 31 && id <= 36;
const QALQALAH_LETTERS = new Set([3, 6, 9, 17, 22]);
const SHORT_VOWELS = new Set([31, 32, 33]);
/** a <-> aa, i <-> ii, u <-> uu */
const OTHER_LENGTH = { 31: 34, 32: 35, 33: 36, 34: 31, 35: 32, 36: 33 };

function lse(a, b) {
  if (a === NEG) return b;
  if (b === NEG) return a;
  return a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b));
}

/** A head as { frames, classes, v: Float64Array } (row by row), from any { frames, classes, values }. */
export function asHead(h) {
  return { frames: h.frames, classes: h.classes, v: Float64Array.from(h.values) };
}

/** Step 2: B is inter1_log_probs with the word bar folded into blank. */
function foldBar(h) {
  const v = Float64Array.from(h.v);
  for (let t = 0; t < h.frames; t++) {
    const o = t * h.classes;
    v[o + BLANK] = lse(v[o + BLANK], v[o + BAR]);
    v[o + BAR] = NEG;
  }
  return { frames: h.frames, classes: h.classes, v };
}

// ---- Step 3: the CTC likelihood -----------------------------------------------------------------------------------

const extLabel = (labels, s) => (s % 2 === 0 ? BLANK : labels[(s - 1) >> 1]);

/** Forward variables of `labels` on head H: alpha[t * S + s], S = 2L + 1 (blank around and between the units). */
function forward(H, labels) {
  const T = H.frames, C = H.classes, S = 2 * labels.length + 1;
  const a = new Float64Array(T * S).fill(NEG);
  a[0] = H.v[BLANK];
  if (S > 1) a[1] = H.v[labels[0]];
  for (let t = 1; t < T; t++) {
    const p = (t - 1) * S, o = t * S, y = t * C;
    for (let s = 0; s < S; s++) {
      const lab = extLabel(labels, s);
      let x = a[p + s];
      if (s > 0) x = lse(x, a[p + s - 1]);
      if (s > 1 && lab !== BLANK && lab !== extLabel(labels, s - 2)) x = lse(x, a[p + s - 2]);
      a[o + s] = x === NEG ? NEG : x + H.v[y + lab];
    }
  }
  return a;
}

/** Backward variables (each includes its own frame's emission). */
function backward(H, labels) {
  const T = H.frames, C = H.classes, S = 2 * labels.length + 1;
  const b = new Float64Array(T * S).fill(NEG);
  const last = (T - 1) * S;
  b[last + S - 1] = H.v[(T - 1) * C + BLANK];
  if (S > 1) b[last + S - 2] = H.v[(T - 1) * C + labels[labels.length - 1]];
  for (let t = T - 2; t >= 0; t--) {
    const n = (t + 1) * S, o = t * S, y = t * C;
    for (let s = 0; s < S; s++) {
      const lab = extLabel(labels, s);
      let x = b[n + s];
      if (s + 1 < S) x = lse(x, b[n + s + 1]);
      if (s + 2 < S) {
        const lab2 = extLabel(labels, s + 2);
        if (lab2 !== BLANK && lab2 !== lab) x = lse(x, b[n + s + 2]);
      }
      b[o + s] = x === NEG ? NEG : x + H.v[y + lab];
    }
  }
  return b;
}

/** LL(H, S) by a full forward pass. */
export function logLikelihood(H, labels) {
  const S = 2 * labels.length + 1;
  const a = forward(H, labels);
  const o = (H.frames - 1) * S;
  return S > 1 ? lse(a[o + S - 1], a[o + S - 2]) : a[o];
}

/**
 * The likelihood of P with units [lo, hi] replaced by `win`, from P's forward and backward variables: a short forward
 * over the changed window on every frame (exact), joined to the backward variables after it.
 */
function windowLikelihood(H, P, fw, bw, lo, hi, win) {
  const T = H.frames, C = H.classes, SP = 2 * P.length + 1;
  const L = P.length;
  if (lo === 0 && hi === L - 1 && win.length === 0) return NEG;
  // The left chain: [prefix's last unit], prefix's trailing blank, then each window unit and the blank after it.
  const hasPL = lo > 0;
  const chain = [];
  if (hasPL) chain.push(P[lo - 1]);
  chain.push(BLANK);
  for (const u of win) chain.push(u, BLANK);
  const K = chain.length;
  const fixed = hasPL ? 2 : 1; // chain states whose alpha is P's own
  const idxPL = 2 * lo - 1, idxPB = 2 * lo;
  const a = new Float64Array(T * K).fill(NEG);
  for (let t = 0; t < T; t++) {
    const o = t * K, y = t * C;
    if (hasPL) a[o] = fw[t * SP + idxPL];
    a[o + fixed - 1] = fw[t * SP + idxPB];
    for (let k = fixed; k < K; k++) {
      const lab = chain[k];
      let x;
      if (t === 0) {
        // A path may start in the first unit of the whole sequence.
        x = !hasPL && k === 1 ? 0 : NEG;
      } else {
        const p = (t - 1) * K;
        x = a[p + k];
        x = lse(x, a[p + k - 1]);
        if (k >= 2 && lab !== BLANK && lab !== chain[k - 2]) x = lse(x, a[p + k - 2]);
      }
      a[o + k] = x === NEG ? NEG : x + H.v[y + lab];
    }
  }
  const Bk = K - 1;
  if (hi === L - 1) {
    // Nothing after the window: end in its last blank or its last unit.
    const o = (T - 1) * K;
    return Bk >= 1 ? lse(a[o + Bk], a[o + Bk - 1]) : a[o + Bk];
  }
  const F = 2 * (hi + 1) + 1; // the first unit after the window, in P's states
  const labF = P[hi + 1];
  const lastLab = Bk >= 1 ? chain[Bk - 1] : null;
  const skipOk = lastLab !== null && lastLab !== labF;
  let total = NEG;
  if (!hasPL && win.length === 0) total = bw[F]; // the path starts in F at frame 0
  for (let t = 0; t + 1 < T; t++) {
    let left = a[t * K + Bk];
    if (skipOk) left = lse(left, a[t * K + Bk - 1]);
    if (left === NEG) continue;
    total = lse(total, left + bw[(t + 1) * SP + F]);
  }
  return total;
}

// ---- Steps 4 to 8: sites, alternatives, evidence -----------------------------------------------------------------

/** Step 5: the alternatives of a window, in order. Each { win, cls, pos, kind, to }. */
function alternatives(window) {
  const out = [];
  for (let j = 0; j < window.length; j++) {
    const u = window[j];
    const group = CONS_OR_NASAL(u) ? [2, 30] : [31, 36];
    for (let id = group[0]; id <= group[1]; id++) {
      if (id === u) continue;
      let cls;
      if (VOWEL(u)) cls = OTHER_LENGTH[u] === id ? (u <= 33 ? 'short_to_long' : 'long_to_short') : 'vowel_sub';
      else cls = 'cons_sub';
      out.push({ win: [...window.slice(0, j), id, ...window.slice(j + 1)], cls, pos: j, kind: 'sub', to: id });
    }
    out.push({ win: [...window.slice(0, j), ...window.slice(j + 1)], cls: VOWEL(u) ? 'vowel_del' : 'cons_del', pos: j, kind: 'del' });
    if (CONS_OR_NASAL(u) && !(j + 1 < window.length && VOWEL(window[j + 1]))) {
      for (let v = 31; v <= 36; v++) {
        out.push({ win: [...window.slice(0, j + 1), v, ...window.slice(j + 1)], cls: 'vowel_ins', pos: j, kind: 'ins', to: v });
      }
    }
  }
  return out;
}

const clip = (x, [lo, hi]) => Math.max(lo, Math.min(hi, x));

function label(alt, names) {
  if (alt.kind === 'del') return `del${alt.pos}`;
  return `${alt.kind}${alt.pos}:${names[alt.to]}`;
}

/** Does a check show? validated by default; experimental or unverified only when chosen; off never. */
function shows(status, name, optIn) {
  if (status === 'validated') return true;
  if (status === 'experimental' || status === 'unverified') return optIn.includes(name);
  return false;
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

// ---- Step 10: spans -----------------------------------------------------------------------------------------------

/** Viterbi alignment of the path on timing_log_probs: spans [first frame, frame after the last] per unit. */
function spans(timing, P, word) {
  // States: blank, word 1's units, blank, word 2's units, ..., blank.
  const states = [{ lab: BLANK, unit: -1 }];
  for (let i = 0; i < P.length; i++) {
    states.push({ lab: P[i], unit: i });
    const lastOfWord = i + 1 === P.length || word[i + 1] !== word[i];
    if (lastOfWord) states.push({ lab: BLANK, unit: -1 });
  }
  const N = states.length, T = timing.frames, C = timing.classes;
  const score = new Float64Array(N).fill(NEG);
  const back = new Int32Array(T * N).fill(-1);
  score[0] = timing.v[states[0].lab];
  if (N > 1) score[1] = timing.v[states[1].lab];
  for (let t = 1; t < T; t++) {
    const prev = Float64Array.from(score);
    for (let s = 0; s < N; s++) {
      // Stay, then move, then jump over a blank: the first of equal scores wins.
      let best = prev[s], from = s;
      if (s >= 1 && prev[s - 1] > best) { best = prev[s - 1]; from = s - 1; }
      if (s >= 2 && states[s].lab !== BLANK && states[s - 1].lab === BLANK && prev[s - 2] > best) { best = prev[s - 2]; from = s - 2; }
      score[s] = best === NEG ? NEG : best + timing.v[t * C + states[s].lab];
      back[t * N + s] = from;
    }
  }
  // End in the last blank or the last unit; the last blank wins a tie.
  let s = N - 1;
  if (N >= 2 && score[N - 2] > score[N - 1]) s = N - 2;
  const first = new Array(P.length).fill(-1), end = new Array(P.length).fill(-1);
  for (let t = T - 1; t >= 0; t--) {
    const u = states[s].unit;
    if (u >= 0) {
      if (end[u] < 0) end[u] = t + 1;
      first[u] = t;
    }
    if (t > 0) s = back[t * N + s];
  }
  return P.map((_, i) => [i, first[i], end[i]]);
}

// ---- The engine --------------------------------------------------------------------------------------------------

/**
 * Runs the engine.
 * - heads: { log_probs, inter1_log_probs, timing_log_probs, attr_qalqalah, gem }, each { frames, classes, values }
 * - calibration: the parsed calibration.json; context: the take's context
 * - input: { units, words, lengthening?: [{ unit, class, scoring }], geminate?: [unit] } (indices without the bars)
 * - names: the model's token names by id; optIn: checks chosen beyond validated
 * Returns { path, path_word, sites, words, spans, madd, qalqalah, gemination, must_flag }, as the vectors write it.
 */
export function runEngine({ heads, calibration, context, input, names, optIn = [] }) {
  const cal = calibration.contexts[context];
  if (!cal) throw new Error(`the calibration has no context ${context}`);
  const classes = calibration.classes;
  const siteSets = Object.keys(cal.sites[classes[0]].thresholds);

  // Step 1: the path and the word of each unit.
  const P = [], pathWord = [];
  input.units.forEach((u, k) => { if (u !== BAR) { P.push(u); pathWord.push(input.words[k]); } });

  // Steps 2-3.
  const A = asHead(heads.log_probs);
  const B = foldBar(asHead(heads.inter1_log_probs));
  const fwA = forward(A, P), bwA = backward(A, P), fwB = forward(B, P), bwB = backward(B, P);
  const S = 2 * P.length + 1;
  const ll = (fw, T) => (S > 1 ? lse(fw[(T - 1) * S + S - 1], fw[(T - 1) * S + S - 2]) : fw[(T - 1) * S]);
  const llPA = ll(fwA, A.frames), llPB = ll(fwB, B.frames);

  const fusion = cal.fusion;
  const evidence = (lo, hi, alt) => {
    const llrA = windowLikelihood(A, P, fwA, bwA, lo, hi, alt.win) - llPA;
    const llrB = windowLikelihood(B, P, fwB, bwB, lo, hi, alt.win) - llPB;
    const a = fusion.a[alt.cls] ?? fusion.a.default;
    let fused = a * llrA + (1 - a) * llrB;
    if (Number.isNaN(fused)) fused = -30;
    return { llrA, llrB, fused: clip(fused, fusion.clip) };
  };
  const fixNaN = (x) => (Number.isNaN(x) ? -30 : x);

  // Steps 4-9: sites.
  const sites = [];
  for (let i = 0; i < P.length; i++) {
    if (!CONSONANT(P[i])) continue;
    const hi = i + 1 < P.length && VOWEL(P[i + 1]) ? i + 1 : i;
    const window = P.slice(i, hi + 1);
    const best = {};
    for (const alt of alternatives(window)) {
      const e = evidence(i, hi, alt);
      if (!best[alt.cls] || e.fused > best[alt.cls].fused) {
        best[alt.cls] = {
          alternative: alt.win, label: label(alt, names),
          llr_log_probs: clip(fixNaN(e.llrA), fusion.clip), llr_inter1: clip(fixNaN(e.llrB), fusion.clip), fused: e.fused,
        };
      }
    }
    const flagged = {};
    for (const set of siteSets) {
      const on = classes.filter((c) => best[c] && shows(cal.sites[c].status, c, optIn) && best[c].fused > cal.sites[c].thresholds[set]);
      let siteClass = null;
      for (const c of on) if (siteClass === null || best[c].fused > best[siteClass].fused) siteClass = c;
      flagged[set] = { classes: on, site_class: siteClass };
    }
    sites.push({ i, window, word: pathWord[i], classes: best, flagged });
  }

  // Step 14: the per-word readout.
  const words = [];
  if (cal.word) {
    const wordSets = Object.keys(cal.word.presets);
    const ids = [...new Set(pathWord)];
    for (const w of ids) {
      const lo = pathWord.indexOf(w), hi = pathWord.lastIndexOf(w);
      const window = P.slice(lo, hi + 1);
      let top = null;
      for (const alt of alternatives(window)) {
        if (alt.win.length === 0) continue;
        const e = evidence(lo, hi, alt);
        if (!top || e.fused > top.fused) top = { fused: e.fused, label: label(alt, names), class: alt.cls, alternative: alt.win, lo, hi };
      }
      const flagged = {};
      for (const set of wordSets) {
        const tau = Math.max(cal.word.presets[set].tau, cal.word.floor);
        flagged[set] = shows(cal.word.status, 'word', optIn) && top !== null && top.fused >= tau;
      }
      words.push({ word: w, ...top, flagged });
    }
  }

  // Step 10: spans.
  const timing = asHead(heads.timing_log_probs);
  const sp = spans(timing, P, pathWord);
  const T20 = timing.frames;

  // Step 11: lengthening.
  const lengthSets = ['strict', 'balanced'];
  const madd = { short_vowel_median_frames: null, items: [] };
  if (cal.madd) {
    const shortLens = [];
    P.forEach((u, i) => { if (SHORT_VOWELS.has(u)) shortLens.push(sp[i][2] - sp[i][1]); });
    const enough = shortLens.length >= (cal.madd.min_short_vowels ?? 0);
    const med = enough ? median(shortLens) : null;
    madd.short_vowel_median_frames = med;
    const entries = new Map((input.lengthening ?? []).map((e) => [e.unit, e]));
    const lastWord = pathWord[pathWord.length - 1];
    const lastLo = pathWord.indexOf(lastWord);
    // The last word is read with its stop.
    for (let i = lastLo; i < P.length; i++) {
      if (VOWEL(P[i]) && P[i] >= 34 && i + 2 === P.length && CONSONANT(P[i + 1])) {
        const e = entries.get(i);
        if (!e || e.class === 'fixed2') entries.set(i, { unit: i, class: 'free', scoring: [2, 4, 6], aared: true });
      }
    }
    for (const e of [...entries.values()].sort((x, y) => x.unit - y.unit)) {
      const i = e.unit;
      const len = sp[i][2] - sp[i][1];
      const ratio = med ? len / med : null;
      const count = {}, flagged = {};
      for (const set of lengthSets) {
        const pc = cal.madd.preset_cuts?.[set];
        const cuts = pc?.[e.class] ?? cal.madd.cuts[e.class] ?? pc?.free ?? cal.madd.cuts.free;
        let c = null;
        if (ratio !== null) {
          const c24 = cuts['2|4'];
          const c46 = cuts['4|6'] > c24 ? cuts['4|6'] : c24;
          c = ratio < c24 ? 2 : ratio < c46 ? 4 : 6;
        }
        count[set] = c;
        let show = shows(cal.madd.status, 'madd', optIn);
        if (e.class === 'lazim') show = show && shows(cal.madd.cuts.lazim?.status ?? 'validated', 'lazim', optIn);
        flagged[set] = show && c !== null && !e.scoring.includes(c);
      }
      madd.items.push({ i, class: e.class, scoring: e.scoring, aared_at_stop: Boolean(e.aared), ratio, count, flagged });
    }
  }

  // Step 12: qalqalah.
  const qalqalah = [];
  const attrQ = heads.attr_qalqalah ? asHead(heads.attr_qalqalah) : null;
  if (cal.qalqalah && attrQ) {
    P.forEach((u, i) => {
      if (!QALQALAH_LETTERS.has(u) || (i + 1 < P.length && VOWEL(P[i + 1]))) return;
      const e = sp[i][2];
      let p = null;
      if (e + 2 < T20) {
        const stop = Math.min(e + 14, T20);
        let sum = 0;
        for (let f = e + 2; f < stop; f++) sum += attrQ.v[f * attrQ.classes + 1] + attrQ.v[f * attrQ.classes + 2];
        p = sum / (stop - (e + 2));
      }
      const flagged = {};
      for (const set of lengthSets) {
        const tau = cal.qalqalah.preset_tau?.[set] ?? cal.qalqalah.tau;
        flagged[set] = shows(cal.qalqalah.status, 'qalqalah', optIn) && p !== null && p < tau;
      }
      qalqalah.push({ i, p_burst: p, flagged });
    });
  }

  // Step 13: gemination.
  const gemination = [];
  const gem = heads.gem ? asHead(heads.gem) : null;
  if (cal.gemination && gem) {
    for (const i of input.geminate ?? []) {
      const [, first, end] = sp[i];
      const stop = Math.max(end, first + 1);
      let sum = 0;
      for (let f = first; f < stop; f++) sum += gem.v[f * gem.classes + 1];
      const p = sum / (stop - first);
      const flagged = {};
      for (const set of lengthSets) {
        const tau = cal.gemination.preset_tau?.[set] ?? cal.gemination.tau;
        flagged[set] = shows(cal.gemination.status, 'gemination', optIn) && p < tau;
      }
      gemination.push({ i, p_held: p, flagged });
    }
  }

  const must_flag = {};
  for (const set of siteSets) must_flag[set] = sites.filter((s) => s.flagged[set].site_class).map((s) => [s.i, s.flagged[set].site_class]);

  return { path: P, path_word: pathWord, sites, words, spans: sp, madd, qalqalah, gemination, must_flag };
}

/** For tests: LL of P with a window replaced, by the fast path and by a full forward. */
export function _crossCheck(head, P, lo, hi, win) {
  const H = asHead(head);
  const fast = windowLikelihood(H, P, forward(H, P), backward(H, P), lo, hi, win);
  const full = logLikelihood(H, [...P.slice(0, lo), ...win, ...P.slice(hi + 1)]);
  return { fast, full };
}
