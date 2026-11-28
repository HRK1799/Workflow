// Bookmarks: ayat the learner saved, newest first, on this device (localStorage).
const KEY = 'bookmarks';

function load(storage) {
  try { return JSON.parse(storage.getItem(KEY) ?? '[]'); } catch { return []; }
}
function save(storage, list) {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: this visit only */ }
}

export function bookmarks(storage = globalThis.localStorage) {
  let list = load(storage);
  return {
    all: () => [...list],
    has: (surah, ayah) => list.some((b) => b.surah === surah && b.ayah === ayah),
    /** Adds or removes; returns true when the ayah is now bookmarked. */
    toggle(surah, ayah, now = Date.now()) {
      if (this.has(surah, ayah)) list = list.filter((b) => !(b.surah === surah && b.ayah === ayah));
      else list = [{ surah, ayah, at: now }, ...list];
      save(storage, list);
      return this.has(surah, ayah);
    },
    remove(surah, ayah) {
      list = list.filter((b) => !(b.surah === surah && b.ayah === ayah));
      save(storage, list);
    },
  };
}
