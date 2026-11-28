// Revision (muraja'a) schedule on the device: every ayah the learner recites with a check gets a next review day.
// No differences found: the gap doubles (1, 2, 4, 8 ... up to 60 days). Differences found: review it tomorrow.
// It schedules practice; it never grades the learner.
const KEY = 'review';
const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

export function reviewSchedule(storage = globalThis.localStorage) {
  let items;
  try { items = JSON.parse(storage.getItem(KEY) ?? '{}'); } catch { items = {}; }
  const save = () => { try { storage.setItem(KEY, JSON.stringify(items)); } catch { /* this visit only */ } };
  return {
    /** After a checked take of an ayah. */
    record(surah, ayah, noDifferences, now = Date.now()) {
      const id = `${surah}:${ayah}`;
      const prev = items[id];
      const gap = noDifferences ? Math.min(60, prev ? Math.max(1, prev.gap * 2) : 1) : 1;
      items[id] = { surah, ayah, gap, due: startOfDay(now) + gap * DAY, last: now };
      save();
      return items[id];
    },
    /** The ayat due today or overdue, most overdue first. */
    due(now = Date.now()) {
      const today = startOfDay(now);
      return Object.values(items).filter((x) => x.due <= today).sort((a, b) => a.due - b.due || a.surah - b.surah || a.ayah - b.ayah);
    },
    count: () => Object.keys(items).length,
    remove(surah, ayah) { delete items[`${surah}:${ayah}`]; save(); },
  };
}
