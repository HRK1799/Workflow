// What an account syncs, and how two copies merge without losing anything: bookmarks and practice days are
// combined, each ayah's revision date takes its latest take, and settings keep this phone's when it has them.
// Recordings never sync: they stay on the phone.
const KEYS = { bookmarks: 'bookmarks', progress: 'progress', review: 'review', reminders: 'reminders', location: 'location' };
const PLAIN = ['method', 'asrSchool', 'reciter', 'surah', 'ayah'];

export function mergeBookmarks(a, b) {
  const m = new Map();
  for (const x of [...(a ?? []), ...(b ?? [])]) {
    const k = `${x.surah}:${x.ayah}`;
    if (!m.has(k) || (x.at ?? 0) > (m.get(k).at ?? 0)) m.set(k, x);
  }
  return [...m.values()].sort((x, y) => (y.at ?? 0) - (x.at ?? 0));
}

export function mergeProgress(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  const takes = { ...a.takes };
  for (const [d, n] of Object.entries(b.takes ?? {})) takes[d] = Math.max(takes[d] ?? 0, n);
  return { days: [...new Set([...(a.days ?? []), ...(b.days ?? [])])].sort(), takes, clear: [...new Set([...(a.clear ?? []), ...(b.clear ?? [])])] };
}

export function mergeReview(a, b) {
  const out = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b ?? {})) if (!out[k] || (v.last ?? 0) > (out[k].last ?? 0)) out[k] = v;
  return out;
}

/** Merges two sync snapshots (local wins for settings it has). */
export function mergeSnapshots(local, remote) {
  local ??= {};
  remote ??= {};
  const out = {
    bookmarks: mergeBookmarks(local.bookmarks, remote.bookmarks),
    progress: mergeProgress(local.progress, remote.progress),
    review: mergeReview(local.review, remote.review),
    reminders: local.reminders ?? remote.reminders ?? null,
    location: local.location ?? remote.location ?? null,
  };
  for (const k of PLAIN) out[k] = local[k] ?? remote[k] ?? null;
  return out;
}

/** This phone's snapshot from its storage. */
export function readSnapshot(storage = globalThis.localStorage) {
  const get = (k) => { try { return JSON.parse(storage.getItem(k) ?? 'null'); } catch { return null; } };
  const out = {};
  for (const [field, key] of Object.entries(KEYS)) out[field] = get(key);
  for (const k of PLAIN) out[k] = storage.getItem(k);
  return out;
}

/** Writes a merged snapshot back to this phone's storage. */
export function writeSnapshot(s, storage = globalThis.localStorage) {
  for (const [field, key] of Object.entries(KEYS)) if (s[field] != null) storage.setItem(key, JSON.stringify(s[field]));
  for (const k of PLAIN) if (s[k] != null) storage.setItem(k, String(s[k]));
}
