// The correction log: runs the documented engine (engine.js) on a whole take, against the ayah the learner chose,
// and words what it found as what the model heard against what the ayah has. Never a ruling on the recitation.
// Lengthening (madd) and shadda need the quran-tajweed-phonetics table, which this app does not ship yet, so they
// are left out; qalqalah is experimental in this calibration and not chosen, so it does not show.
import { runEngine } from './engine.js';
import { TOKEN_NAMES } from './tokens.js';
import { tokensToArabic } from '../arabic.js';

export const SET = 'strict';
/** The heads the engine reads, asked for in the take's session options (with conf for the decoded layer). */
export const ENGINE_HEADS = ['log_probs', 'inter1_log_probs', 'timing_log_probs', 'gem', 'attr_qalqalah', 'conf'];

const WHAT = {
  vowel_sub: 'a different vowel',
  vowel_del: 'a vowel left out',
  vowel_ins: 'an extra vowel',
  short_to_long: 'a short vowel held long',
  long_to_short: 'a long vowel cut short',
  cons_sub: 'a different letter',
  cons_del: 'a letter left out',
};

/** Why the engine cannot judge this take, or null when it can. */
export function cannotJudge(model) {
  if (!model?.calibration) return 'This model build has no calibration, so the app shows what was heard and judges nothing.';
  if (!model?.reference) return 'This model build has no ayah reference, so the app shows what was heard and judges nothing.';
  return null;
}

const ar = (units) => tokensToArabic(units.map((u) => TOKEN_NAMES[u]));

/**
 * The log for one take: [{ word, expected, heard, what }], in reading order.
 * heads: the take's TajweedHeads; ref: model.reference.units(surah, ayah); context: the take's context.
 */
export function correctionLog({ heads, calibration, context, ref, names }) {
  const get = (n) => {
    const h = heads.get(n);
    if (!h) throw new Error(`the take has no ${n} head`);
    return { frames: h.frames, classes: h.classes, values: h.values };
  };
  const r = runEngine({
    heads: Object.fromEntries(['log_probs', 'inter1_log_probs', 'timing_log_probs', 'gem', 'attr_qalqalah'].map((n) => [n, get(n)])),
    calibration,
    context,
    input: { units: ref.units, words: ref.words, lengthening: [], geminate: [] },
    names: names ?? TOKEN_NAMES,
  });
  const P = r.path, W = r.path_word;
  const wordUnits = (w) => P.filter((_, i) => W[i] === w);
  const order = [...new Set(W)];
  const entries = [];
  const flaggedWords = new Set();
  for (const s of r.sites) {
    const cls = s.flagged[SET].site_class;
    if (!cls) continue;
    const alt = s.classes[cls].alternative;
    const lo = W.indexOf(s.word);
    const units = wordUnits(s.word);
    const at = s.i - lo;
    const heard = [...units.slice(0, at), ...alt, ...units.slice(at + s.window.length)];
    entries.push({ word: order.indexOf(s.word) + 1, expected: ar(units), heard: ar(heard), what: WHAT[cls] ?? cls, at: s.i });
    flaggedWords.add(s.word);
  }
  for (const w of r.words) {
    if (!w.flagged[SET] || flaggedWords.has(w.word)) continue;
    entries.push({ word: order.indexOf(w.word) + 1, expected: ar(wordUnits(w.word)), heard: ar(w.alternative), what: WHAT[w.class] ?? w.class, at: w.lo });
  }
  entries.sort((a, b) => a.at - b.at);
  return { entries, words: order.length };
}
