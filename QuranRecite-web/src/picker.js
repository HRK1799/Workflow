// The ayah picker's logic: searching the 114 surahs by number or name, and the recently opened ayat.
import { SURAHS } from './quran.js';

const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
// "Al-Mulk", "An-Nas", "Ash-Shams": the article is optional when searching.
const bare = (s) => fold(s).replace(/^(al|an|ar|as|ash|at|ad|adh|az|ath)(?=[a-z]{3})/, '');

/** Surahs matching a query: [{ n, name, ayat }], by number or by name (any part, article optional). */
export function searchSurahs(q) {
  const all = SURAHS.map(([name, ayat], i) => ({ n: i + 1, name, ayat }));
  const f = fold(q);
  if (!f) return all;
  if (/^\d+$/.test(f)) return all.filter((s) => String(s.n).startsWith(f));
  const starts = all.filter((s) => bare(s.name).startsWith(bare(q)) || fold(s.name).startsWith(f));
  const within = all.filter((s) => !starts.includes(s) && fold(s.name).includes(f));
  return [...starts, ...within];
}

/** Adds an ayah to the front of the recent list (no duplicates, at most `max`). */
export function pushRecent(list, { surah, ayah }, max = 6) {
  return [{ surah, ayah }, ...(Array.isArray(list) ? list : []).filter((x) => !(x.surah === surah && x.ayah === ayah))].slice(0, max);
}
