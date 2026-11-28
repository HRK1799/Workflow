// Bookmarks: ayat the learner saved, newest first, on this device (localStorage).
const KEY = 'bookmarks';

function load(storage) {
  try { return JSON.parse(storage.getItem(KEY) ?? '[]'); } catch { return []; }
}
function save(storage, list) {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: this visit only */ }
}

/** Read fresh from storage on every call, so a sync's merged copy is never overwritten by an old one. */
export function bookmarks(storage = globalThis.localStorage) {
  let list;
  const fresh = () => { list = load(storage); return list; };
  return {
    all: () => [...fresh()],
    has: (surah, ayah) => fresh().some((b) => b.surah === surah && b.ayah === ayah),
    /** Adds or removes; returns true when the ayah is now bookmarked. */
    toggle(surah, ayah, now = Date.now()) {
      fresh();
      if (list.some((b) => b.surah === surah && b.ayah === ayah)) list = list.filter((b) => !(b.surah === surah && b.ayah === ayah));
      else list = [{ surah, ayah, at: now }, ...list];
      save(storage, list);
      return this.has(surah, ayah);
    },
    remove(surah, ayah) {
      list = fresh().filter((b) => !(b.surah === surah && b.ayah === ayah));
      save(storage, list);
    },
  };
}
