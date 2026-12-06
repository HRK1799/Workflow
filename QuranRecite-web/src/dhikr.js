// The Dhikr tab, the pure part: the library (src/dhikr.json, built by tools/build_dhikr.py from tools/dhikr_source.py,
// each entry with its source), counting through an entry (one phrase or a sequence of steps), the counts kept on this
// phone and the day streak. A count comes only from a narration; where none is narrated the reciter picks their own.

/** Counts offered to choose from (beside the narrated one, where there is one): 0 means count freely, with no end. */
export const FREE_GOALS = [7, 33, 100, 1000, 0];
/** A count the reciter may choose: a whole number from 0 (no limit) to 9999. */
export const validGoal = (v) => Number.isInteger(v) && v >= 0 && v <= 9999;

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

/** The narrated count of a one-phrase entry, or null. */
export const narratedOf = (it) => (stepsOf(it).length === 1 ? stepsOf(it)[0].n || null : null);

/**
 * The count for each step. A one-phrase entry counts to the reciter's chosen goal when they chose one, else to its
 * narrated count, else 33 (goal 0: free counting). A sequence keeps its narrated counts.
 */
export const targetsOf = (it, goal = null) => {
  const steps = stepsOf(it);
  if (steps.length === 1) return [goal ?? (steps[0].n || 33)];
  return steps.map((s) => s.n || goal || 33);
};

/** Total taps to finish the entry, or 0 when counting freely. */
export const totalOf = (it, goal) => { const t = targetsOf(it, goal); return t.includes(0) ? 0 : t.reduce((a, b) => a + b, 0); };

/** A fresh count: on the first step, nothing counted. extra: counts beyond the end, for those who keep going. */
export const startCount = () => ({ step: 0, n: 0, done: false, extra: 0 });

/**
 * One tap. Returns { c, stepDone, done, extra }: the new count, whether that tap finished a step, whether it finished
 * the whole entry, and whether it was a count beyond the end (after finishing, every tap counts on as extra).
 * Free counting never finishes.
 */
export function tap(c, it, goal) {
  if (c.done) return { c: { ...c, extra: (c.extra || 0) + 1 }, stepDone: false, done: false, extra: true };
  const targets = targetsOf(it, goal);
  const target = targets[c.step];
  const n = c.n + 1;
  if (!target || n < target) return { c: { ...c, n }, stepDone: false, done: false, extra: false };
  const last = c.step === targets.length - 1;
  return last
    ? { c: { step: c.step, n, done: true, extra: 0 }, stepDone: true, done: true, extra: false }
    : { c: { step: c.step + 1, n: 0, done: false, extra: 0 }, stepDone: true, done: false, extra: false };
}

/** Takes back the last tap: an extra count first, then back through the steps. A fresh count stays as it is. */
export function untap(c, it, goal) {
  if (c.extra > 0) return { ...c, extra: c.extra - 1 };
  const targets = targetsOf(it, goal);
  if (c.done) return { step: c.step, n: c.n - 1, done: false, extra: 0 };
  if (c.n > 0) return { ...c, n: c.n - 1 };
  if (c.step > 0) return { step: c.step - 1, n: targets[c.step - 1] - 1, done: false, extra: 0 };
  return c;
}

/** All counts made so far in this entry, beyond the end included. */
export function counted(c, it, goal) {
  const targets = targetsOf(it, goal);
  return targets.slice(0, c.step).reduce((a, b) => a + b, 0) + c.n + (c.extra || 0);
}

/** How far through the current step, 0 to 1 (a sequence fills the picture once per step); free counting goes round every `loop` taps. */
export function fraction(c, it, goal, loop = 33) {
  const target = targetsOf(it, goal)[c.step];
  if (!target) return (c.n % loop) / loop;
  return c.done ? 1 : c.n / target;
}

// ---- Kept on this phone ----
const KEY = 'dhikr';
export const DEFAULT_STATE = { days: {}, goals: {}, scenes: {}, recent: [], fav: [], garden: [], animations: true, haptics: true, sound: false };
const GARDEN_KEPT = 2000;
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

export function loadState(storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage.getItem(KEY) ?? 'null'); } catch { /* defaults */ }
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const days = obj(s?.days);
  // My Garden: one plant for each dhikr finished on a day. Gardens from before it was kept are planted from the days.
  const garden = Array.isArray(s?.garden)
    ? s.garden.filter((e) => e && typeof e.id === 'string' && isDay(e.d)).map(({ id, d }) => ({ id, d })).slice(-GARDEN_KEPT)
    : Object.entries(days).filter(([d]) => isDay(d)).sort(([a], [b]) => (a < b ? -1 : 1))
      .flatMap(([d, v]) => (Array.isArray(v?.done) ? v.done.filter((id) => typeof id === 'string').map((id) => ({ id, d })) : []));
  return {
    days,
    goals: Object.fromEntries(Object.entries(obj(s?.goals)).filter(([, v]) => validGoal(v))),
    scenes: Object.fromEntries(Object.entries(obj(s?.scenes)).filter(([, v]) => typeof v === 'string' && /^[a-z]+$/.test(v))),
    recent: list(s?.recent).slice(0, 6),
    fav: list(s?.fav),
    garden,
    animations: s?.animations !== false,
    haptics: s?.haptics !== false,
    sound: s?.sound === true,
  };
}

export function saveState(s, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* this visit only */ }
}

/** Adds taps (and a finished entry) to today's record, and plants the garden the first time an entry is finished in a day. Keeps the last 60 days. */
export function record(s, { id, taps = 0, finished = false }, now = new Date()) {
  const k = dayKey(now);
  const day = { taps: 0, done: [], ...s.days[k] };
  day.taps = Math.max(0, day.taps + taps);
  const planted = finished && !day.done.includes(id);
  if (planted) day.done = [...day.done, id];
  const days = Object.fromEntries(Object.entries({ ...s.days, [k]: day }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-60));
  const garden = planted ? [...(s.garden || []), { id, d: k }].slice(-GARDEN_KEPT) : (s.garden || []);
  return { ...s, days, garden };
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
