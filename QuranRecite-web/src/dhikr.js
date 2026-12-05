// The Dhikr tab, the pure part: the library (src/dhikr.json, built by tools/build_dhikr.py from tools/dhikr_source.py,
// each entry with its source), counting through an entry (one phrase or a sequence of steps), the counts kept on this
// phone and the day streak. A count comes only from a narration; where none is narrated the reciter picks their own.

/** Counts offered when no number is narrated: 0 means count freely, with no end. */
export const FREE_GOALS = [33, 100, 0];

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export { dayKey };

/** Letters only, without harakat, for search ("subhanallah" finds سُبْحَانَ اللَّهِ's entry by its transliteration). */
const fold = (s) => String(s || '').toLowerCase()
  .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
  .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[‘’'`ʿʾ\-]/g, '').replace(/\s+/g, ' ').trim();

/** Entries matching a category ('' for all) and a search in Arabic, transliteration, meaning or source. */
export function filterItems(items, { cat = '', q = '' } = {}) {
  const words = fold(q).split(' ').filter(Boolean);
  return items.filter((it) => {
    if (cat && it.cat !== cat) return false;
    if (!words.length) return true;
    const hay = fold([it.ar, it.tr, it.en, it.src, it.when, ...(it.steps || []).flatMap((s) => [s.ar, s.tr, s.en])].join(' '));
    const tight = hay.replace(/ /g, '');
    return words.every((w) => hay.includes(w) || tight.includes(w));
  });
}

/** The steps of an entry: its own sequence, or one step with its narrated count (null when none is narrated). */
export const stepsOf = (it) => (it.steps?.length ? it.steps : [{ ar: it.ar, tr: it.tr, en: it.en, n: it.n ?? null }]);

/** Whether the reciter chooses the count (nothing narrated). */
export const needsGoal = (it) => stepsOf(it).length === 1 && !stepsOf(it)[0].n;

/** The count for each step: the narrated one, else the chosen goal (0: free counting). */
export const targetsOf = (it, goal = 33) => stepsOf(it).map((s) => s.n || goal);

/** Total taps to finish the entry, or 0 when counting freely. */
export const totalOf = (it, goal) => { const t = targetsOf(it, goal); return t.includes(0) ? 0 : t.reduce((a, b) => a + b, 0); };

/** A fresh count: on the first step, nothing counted. */
export const startCount = () => ({ step: 0, n: 0, done: false });

/**
 * One tap. Returns { c, stepDone, done }: the new count, whether that tap finished a step, and whether it finished
 * the whole entry. After the last step the count stays finished; free counting never finishes.
 */
export function tap(c, it, goal) {
  if (c.done) return { c, stepDone: false, done: false };
  const targets = targetsOf(it, goal);
  const target = targets[c.step];
  const n = c.n + 1;
  if (!target || n < target) return { c: { ...c, n }, stepDone: false, done: false };
  const last = c.step === targets.length - 1;
  return last
    ? { c: { step: c.step, n, done: true }, stepDone: true, done: true }
    : { c: { step: c.step + 1, n: 0, done: false }, stepDone: true, done: false };
}

/** How far through the current step, 0 to 1 (a sequence fills the picture once per step); free counting goes round every `loop` taps. */
export function fraction(c, it, goal, loop = 33) {
  const target = targetsOf(it, goal)[c.step];
  if (!target) return (c.n % loop) / loop;
  return c.done ? 1 : c.n / target;
}

// ---- Kept on this phone ----
const KEY = 'dhikr';
export const DEFAULT_STATE = { days: {}, goals: {}, recent: [], fav: [], animations: true, haptics: true };

export function loadState(storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage.getItem(KEY) ?? 'null'); } catch { /* defaults */ }
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return {
    days: obj(s?.days),
    goals: Object.fromEntries(Object.entries(obj(s?.goals)).filter(([, v]) => FREE_GOALS.includes(v))),
    recent: list(s?.recent).slice(0, 6),
    fav: list(s?.fav),
    animations: s?.animations !== false,
    haptics: s?.haptics !== false,
  };
}

export function saveState(s, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* this visit only */ }
}

/** Adds taps (and a finished entry) to today's record. Keeps the last 60 days. */
export function record(s, { id, taps = 0, finished = false }, now = new Date()) {
  const k = dayKey(now);
  const day = { taps: 0, done: [], ...s.days[k] };
  day.taps += taps;
  if (finished && !day.done.includes(id)) day.done = [...day.done, id];
  const days = Object.fromEntries(Object.entries({ ...s.days, [k]: day }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-60));
  return { ...s, days };
}

/** Most recent first, without repeats, at most six. */
export const pushRecent = (s, id) => ({ ...s, recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 6) });
export const toggleFav = (s, id) => ({ ...s, fav: s.fav.includes(id) ? s.fav.filter((x) => x !== id) : [...s.fav, id] });

export const today = (s, now = new Date()) => ({ taps: 0, done: [], ...s.days[dayKey(now)] });

/** Days in a row with any dhikr counted, up to today (or yesterday, while today has none yet). */
export function streak(s, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!(s.days[dayKey(d)]?.taps > 0)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (s.days[dayKey(d)]?.taps > 0) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}
