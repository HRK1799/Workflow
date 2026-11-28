// The correction log: runs the documented engine (engine.js) on a whole take, against the ayah the learner chose,
// and words what it found as what the model heard against what the ayah has. Never a ruling on the recitation.
// Lengthening (madd) comes from the tajweed table (tajweed.js); qalqalah shows only when the learner chooses it
// (experimental in this calibration: marked not validated yet); shadda is off in this calibration and never shows.
import { runEngine } from './engine.js';
import { ayahTajweed, citedRule, citation } from './tajweed.js';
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

const countWords = (xs) => (xs.length === 1 ? String(xs[0]) : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);

/**
 * The log for one take: { entries: [{ word, expected, heard?, detail?, what, cite?, experimental? }], words, madd }.
 * heads: the take's TajweedHeads; ref: model.reference.units(surah, ayah); context: the take's context;
 * table: the tajweed table (or null); qalqalah: the learner chose the experimental qalqalah check.
 */
export function correctionLog({ heads, calibration, context, ref, names, table = null, surah, ayah, qalqalah = false }) {
  const tj = table ? ayahTajweed(table, surah, ayah, ref.units) : null;
  const get = (n) => {
    const h = heads.get(n);
    if (!h) throw new Error(`the take has no ${n} head`);
    return { frames: h.frames, classes: h.classes, values: h.values };
  };
  const r = runEngine({
    heads: Object.fromEntries(['log_probs', 'inter1_log_probs', 'timing_log_probs', 'gem', 'attr_qalqalah'].map((n) => [n, get(n)])),
    calibration,
    context,
    input: { units: ref.units, words: ref.words, lengthening: tj?.lengthening ?? [], geminate: tj?.geminate ?? [] },
    names: names ?? TOKEN_NAMES,
    optIn: qalqalah ? ['qalqalah'] : [],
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
  // Lengthening: only with the table (the madd classes and counts come from it).
  if (tj) {
    const entryAt = new Map(tj.lengthening.map((e) => [e.unit, e]));
    for (const m of r.madd.items) {
      if (!m.flagged[SET]) continue;
      const w = W[m.i];
      const rule = citedRule('madd', { item: m, entry: entryAt.get(m.i) });
      entries.push({
        word: order.indexOf(w) + 1, expected: ar(wordUnits(w)), at: m.i,
        what: 'a madd (lengthening) of another length',
        detail: `The model heard about ${m.count[SET]} counts where the ayah has ${countWords(m.scoring)}.`,
        cite: rule ? citation(table, rule) : null,
      });
    }
  }
  if (qalqalah) {
    for (const q of r.qalqalah) {
      if (!q.flagged[SET]) continue;
      const w = W[q.i];
      const rule = citedRule('qalqalah', { rule: tj?.qalqalahRules.get(q.i) });
      entries.push({
        word: order.indexOf(w) + 1, expected: ar(wordUnits(w)), at: q.i, experimental: true,
        what: 'qalqalah (the echo on a stopped letter) not heard',
        detail: 'This check is experimental: not validated yet.',
        cite: rule && table ? citation(table, rule) : null,
      });
    }
  }
  entries.sort((a, b) => a.at - b.at);
  return { entries, words: order.length, madd: Boolean(tj) };
}
