// "My adhkar": bundles of ayat the reciter puts together from the Quran (one or more ranges, from any surahs), to
// read and listen to with a reciter, or to repeat in the Dhikr counter with a count of their own choice (or none).
// Kept on this phone. Only surah and ayah numbers are chosen here: the text itself comes from the Quran text service
// (ayahtext.js) and the recitation from everyayah.com, never typed in.
import { SURAHS } from './quran.js';

const KEY = 'myAdhkar';
export const MAX_AYAT = 60; // in one bundle: enough for a few surahs or passages, short enough to load at once
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

/** The saved bundles (newest first). Entries saved before bundles existed (one range) are read as one-part bundles. */
export function loadMine(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(KEY) || '[]');
    if (!Array.isArray(v)) return [];
    return v.filter((x) => x && typeof x.id === 'string' && x.id.startsWith('my-'))
      .map((x) => (x.parts || !x.range ? x : { ...x, parts: [x.range] }));
  } catch { return []; }
}
export function saveMine(list, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: kept for this visit only */ }
}

/** Checks one range: { surah, from, to } numbers. Returns an error message, or '' when it is fine. */
export function checkRange({ surah, from, to }) {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return 'Choose a surah.';
  const max = SURAHS[surah - 1][1];
  if (!Number.isInteger(from) || from < 1 || from > max) return `The first ayah is a number from 1 to ${max}.`;
  if (!Number.isInteger(to) || to < from || to > max) return `The last ayah is a number from ${from} to ${max}.`;
  if (to - from + 1 > MAX_AYAT) return `A bundle holds at most ${MAX_AYAT} ayat.`;
  return '';
}

export const countOf = (parts) => parts.reduce((s, p) => s + p.to - p.from + 1, 0);

/** Checks a whole bundle before saving: { parts, n }. */
export function checkBundle({ parts, n = null }) {
  if (!parts?.length) return 'Add at least one range of ayat.';
  for (const p of parts) { const e = checkRange(p); if (e) return e; }
  if (countOf(parts) > MAX_AYAT) return `A bundle holds at most ${MAX_AYAT} ayat; this one has ${countOf(parts)}.`;
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > 9999)) return 'How many times: a whole number from 1 to 9999, or leave it empty.';
  return '';
}

/** The reference of a range: "Al-Baqarah 2:255" or "Al-Baqarah 2:284–286". */
export const refOf = (surah, from, to) => `${SURAHS[surah - 1][0]} ${surah}:${from}${to > from ? `–${to}` : ''}`;
const srcOf = ({ surah, from, to }) => `${surah}:${from}${to > from ? `–${to}` : ''}`;

/** Every ayah of the parts, in order: [{ s, a }]. */
export const ayatOf = (parts) => parts.flatMap((p) => Array.from({ length: p.to - p.from + 1 }, (_, i) => ({ s: p.surah, a: p.from + i })));

/**
 * Builds a bundle from its parts and the texts of its ayat ([{ arabic, translation }] in the order of ayatOf).
 * It has the shape of the Dhikr library's entries, so the same counter opens it; `ayat` keeps each ayah for reading
 * and listening.
 */
export function makeMine({ parts, n = null, name = '' }, texts, now = Date.now()) {
  const ayat = ayatOf(parts).map((x, i) => ({ ...x, ...texts[i] }));
  const many = ayat.length > 1;
  const ref = parts.map((p) => refOf(p.surah, p.from, p.to)).join(' · ');
  return {
    id: `my-${now.toString(36)}`,
    cat: 'mine',
    scene: 'light',
    name: name.trim().slice(0, 60) || (ref.length <= 60 ? ref : `${ref.slice(0, 58).replace(/\s+\S*$/, '')}…`),
    ar: ayat.map((x) => `${x.arabic} ﴿${arNum(x.a)}﴾`).join(' '),
    tr: '',
    en: ayat.map((x) => (many ? `(${x.s}:${x.a}) ${x.translation}` : x.translation)).join(' '),
    src: `Quran ${parts.map(srcOf).join(', ')}`,
    n: null, // no narrated count: the count is the reciter's own choice
    goal: n ?? 0, // 0: no limit
    quran: true,
    parts,
    ayat,
  };
}
