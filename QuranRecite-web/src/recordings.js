// The learner's recordings, kept on this device only (IndexedDB), until they delete them. Never uploaded.
// Samples are stored as 16-bit integers to halve the space. If storage is unavailable (private mode), recordings
// live in memory for this visit only.

const DB = 'quran-recite';
const STORE = 'recordings';
const memory = new Map();
let memoryId = 1;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(result.result ?? result); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

const toInt16 = (f) => Int16Array.from(f, (s) => Math.max(-32768, Math.min(32767, Math.round(s * 32767))));
const toFloat = (i) => Float32Array.from(i, (s) => s / 32767);

/** Saves a recording; returns it with its id. */
export async function saveRecording({ samples, sampleRate, heard = '', kind = 'recite' }) {
  const rec = { samples: toInt16(samples), sampleRate, heard, kind, createdAt: Date.now() };
  try {
    const req = await tx('readwrite', (s) => s.add(rec));
    return { ...rec, id: req, samples };
  } catch {
    const id = `m${memoryId++}`;
    memory.set(id, { ...rec, id });
    return { ...rec, id, samples };
  }
}

/** Every recording, newest first, with Float32 samples. */
export async function listRecordings() {
  let rows = [];
  try { rows = await tx('readonly', (s) => s.getAll()); } catch { /* storage unavailable */ }
  return [...rows, ...memory.values()]
    .map((r) => ({ ...r, samples: toFloat(r.samples) }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteRecording(id) {
  if (memory.delete(id)) return;
  try { await tx('readwrite', (s) => s.delete(id)); } catch { /* nothing stored */ }
}
