// "My adhkar": adhkar the reciter builds from the Quran by choosing a surah and a range of ayat, with how many times
// to say them (or no count). Kept on this phone. Only the surah and ayah numbers are chosen here: the text itself
// comes from the Quran text service (ayahtext.js), never typed in.
import { SURAHS } from './quran.js';

const KEY = 'myAdhkar';
export const MAX_AYAT = 30; // a range longer than this is reading, not an adhkar to repeat
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

/** The saved list (newest first). */
export function loadMine(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && x.id.startsWith('my-')) : [];
  } catch { return []; }
}
export function saveMine(list, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: kept for this visit only */ }
}

/** Checks a choice: { surah, from, to, n } numbers. Returns an error message, or '' when it is fine. */
export function checkRange({ surah, from, to, n = null }) {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return 'Choose a surah.';
  const max = SURAHS[surah - 1][1];
  if (!Number.isInteger(from) || from < 1 || from > max) return `The first ayah is a number from 1 to ${max}.`;
  if (!Number.isInteger(to) || to < from || to > max) return `The last ayah is a number from ${from} to ${max}.`;
  if (to - from + 1 > MAX_AYAT) return `Choose at most ${MAX_AYAT} ayat at a time.`;
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > 9999)) return 'How many times: a whole number from 1 to 9999, or leave it empty.';
  return '';
}

/** The reference of a range: "Al-Baqarah 2:255" or "Al-Baqarah 2:284–286". */
export const refOf = (surah, from, to) => `${SURAHS[surah - 1][0]} ${surah}:${from}${to > from ? `–${to}` : ''}`;

/**
 * Builds a counter entry from a range and its texts ([{ arabic, translation }] in ayah order).
 * now: for the id. The entry has the shape of the Dhikr library's entries, so the same counter opens it.
 */
export function makeMine({ surah, from, to, n = null, name = '' }, texts, now = Date.now()) {
  const ref = refOf(surah, from, to);
  const ayat = texts.map((t, i) => ({ a: from + i, ...t }));
  return {
    id: `my-${now.toString(36)}`,
    cat: 'mine',
    scene: 'light',
    name: name.trim().slice(0, 60) || ref,
    ar: ayat.map((x) => `${x.arabic} ﴿${arNum(x.a)}﴾`).join(' '),
    tr: '',
    en: ayat.map((x) => (ayat.length > 1 ? `(${x.a}) ${x.translation}` : x.translation)).join(' '),
    src: `Quran ${surah}:${from}${to > from ? `–${to}` : ''}`,
    n: null, // no narrated count: the count is the reciter's own choice
    goal: n ?? 0, // 0: no limit
    quran: true,
    range: { surah, from, to },
  };
}
