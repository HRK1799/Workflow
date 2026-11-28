// The Daily Ayah: one ayah per calendar day, the same for everyone on that day, walking the whole Quran in a
// spread-out order (a step coprime with 6,236 visits every ayah once before repeating).
import { SURAHS } from './quran.js';

export const TOTAL_AYAT = 6236;
const STEP = 2027; // prime, coprime with 6236 = 2^2 * 1559
const EPOCH = Date.UTC(2026, 0, 1);

/** surah and ayah of the n-th ayah of the Quran (1-based). */
export function ayahAt(n) {
  let left = n;
  for (let s = 0; s < SURAHS.length; s++) {
    if (left <= SURAHS[s][1]) return { surah: s + 1, ayah: left };
    left -= SURAHS[s][1];
  }
  throw new Error(`no ayah ${n}`);
}

/** The Daily Ayah for a local calendar day. */
export function dailyAyah(date = new Date()) {
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / 86400000);
  const n = (((day * STEP) % TOTAL_AYAT) + TOTAL_AYAT) % TOTAL_AYAT + 1;
  return ayahAt(n);
}
