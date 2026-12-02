// The water tracker: each confirmed water reminder counts as one glass of about 200 ml (an average glass), against a
// daily target the user sets. Kept on this phone only, with the photo taken for a Medium reminder as a small thumbnail.
export const GLASS_ML = 200;
export const DEFAULT_GOAL_ML = 2000;
export const GOALS_ML = [1500, 2000, 2500, 3000, 3500];
const KEY = 'waterLog';
const KEEP_DAYS = 7;

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** How many water reminders a day the settings give ({ everyMin, from, to }), and how much water that is. */
export function waterPlan(water, goalMl = DEFAULT_GOAL_ML) {
  const span = hm(water.to) - hm(water.from);
  const count = span < 0 ? 0 : Math.floor(span / water.everyMin) + 1;
  const ml = count * GLASS_ML;
  return { count, ml, goalMl, glassesForGoal: Math.ceil(goalMl / GLASS_ML), short: Math.max(0, goalMl - ml) };
}

function readLog(storage) {
  try { return JSON.parse(storage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; }
}
function writeLog(log, storage) {
  const days = Object.keys(log).sort().slice(-KEEP_DAYS);
  try { storage.setItem(KEY, JSON.stringify(Object.fromEntries(days.map((d) => [d, log[d]])))); } catch { /* full or private mode */ }
}

/** Adds one glass (200 ml) now; photo: an optional small data URL. Returns today's entries. */
export function logGlass({ photo = null, via = 'manual', at = Date.now() } = {}, storage = globalThis.localStorage) {
  const log = readLog(storage);
  const key = dayKey(new Date(at));
  log[key] = [...(log[key] ?? []), { at, ml: GLASS_ML, via, ...(photo ? { photo } : {}) }];
  writeLog(log, storage);
  return log[key];
}

/** Removes the last glass logged today (an undo). */
export function undoGlass(storage = globalThis.localStorage, now = Date.now()) {
  const log = readLog(storage);
  const key = dayKey(new Date(now));
  if (log[key]?.length) { log[key].pop(); writeLog(log, storage); }
  return log[key] ?? [];
}

/** Today's total: { ml, glasses, entries }. */
export function today(storage = globalThis.localStorage, now = Date.now()) {
  const entries = readLog(storage)[dayKey(new Date(now))] ?? [];
  return { ml: entries.reduce((n, e) => n + (e.ml || 0), 0), glasses: entries.length, entries };
}
