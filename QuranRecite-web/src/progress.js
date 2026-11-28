// Practice progress on this device: the days practised (for a streak), takes today and the ayat checked with no
// differences found. Counts of the learner's own practice only, never a score of their recitation.
const KEY = 'progress';

export const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Consecutive days practised up to today (or up to yesterday, while today is not practised yet). */
export function streak(days, now = Date.now()) {
  const set = new Set(days);
  let t = now;
  if (!set.has(dayKey(t))) t -= 86400000;
  let n = 0;
  while (set.has(dayKey(t))) { n++; t -= 86400000; }
  return n;
}

/** Read fresh from storage on every call, so a sync's merged copy is never overwritten by an old one. */
export function progress(storage = globalThis.localStorage) {
  let p;
  const fresh = () => {
    try { p = JSON.parse(storage.getItem(KEY) ?? 'null'); } catch { p = null; }
    p ??= { days: [], takes: {}, clear: [] };
    return p;
  };
  const save = () => { try { storage.setItem(KEY, JSON.stringify(p)); } catch { /* this visit only */ } };
  return {
    /** A take was made; `clear` when the check found no differences for this ayah. */
    addTake({ surah, ayah, clear = false }, now = Date.now()) {
      fresh();
      const d = dayKey(now);
      if (!p.days.includes(d)) p.days.push(d);
      p.takes[d] = (p.takes[d] ?? 0) + 1;
      const id = `${surah}:${ayah}`;
      if (clear && !p.clear.includes(id)) p.clear.push(id);
      save();
    },
    summary(now = Date.now()) {
      fresh();
      return { streak: streak(p.days, now), today: p.takes[dayKey(now)] ?? 0, clear: p.clear.length };
    },
    isClear: (surah, ayah) => fresh().clear.includes(`${surah}:${ayah}`),
  };
}
