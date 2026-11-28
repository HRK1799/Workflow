import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSnapshots, readSnapshot, writeSnapshot } from '../src/sync.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('two phones merge without losing bookmarks, practice days or revision dates', () => {
  const phone = {
    bookmarks: [{ surah: 112, ayah: 1, at: 5 }, { surah: 1, ayah: 1, at: 1 }],
    progress: { days: ['2026-11-27', '2026-11-28'], takes: { '2026-11-28': 3 }, clear: ['112:1'] },
    review: { '112:1': { gap: 2, last: 50 } },
    method: 'Karachi',
  };
  const server = {
    bookmarks: [{ surah: 2, ayah: 255, at: 9 }, { surah: 1, ayah: 1, at: 7 }],
    progress: { days: ['2026-11-26'], takes: { '2026-11-28': 5 }, clear: ['1:1'] },
    review: { '112:1': { gap: 4, last: 90 }, '1:1': { gap: 1, last: 10 } },
    method: 'MWL', reciter: 'Alafasy_128kbps',
  };
  const m = mergeSnapshots(phone, server);
  assert.deepEqual(m.bookmarks.map((b) => `${b.surah}:${b.ayah}`), ['2:255', '1:1', '112:1']);
  assert.deepEqual(m.progress.days, ['2026-11-26', '2026-11-27', '2026-11-28']);
  assert.equal(m.progress.takes['2026-11-28'], 5);
  assert.deepEqual(m.progress.clear.sort(), ['112:1', '1:1']);
  assert.equal(m.review['112:1'].gap, 4, 'the latest take wins');
  assert.ok(m.review['1:1']);
  assert.equal(m.method, 'Karachi', "this phone's setting wins");
  assert.equal(m.reciter, 'Alafasy_128kbps', 'a setting this phone lacks comes from the server');
});

test('a new phone takes everything from the server', () => {
  const m = mergeSnapshots({}, { bookmarks: [{ surah: 1, ayah: 1, at: 1 }], progress: { days: ['d'], takes: {}, clear: [] } });
  assert.equal(m.bookmarks.length, 1);
  assert.deepEqual(m.progress.days, ['d']);
});

test('snapshots read and write this phone storage', () => {
  const s = memory();
  writeSnapshot({ bookmarks: [{ surah: 1, ayah: 1, at: 1 }], method: 'ISNA' }, s);
  const r = readSnapshot(s);
  assert.equal(r.bookmarks.length, 1);
  assert.equal(r.method, 'ISNA');
  assert.equal(r.progress, null);
});

test('a phone with nothing saved (null, as storage gives) takes the server copy', () => {
  const empty = { bookmarks: null, progress: null, review: null, reminders: null, location: null, method: null };
  const m = mergeSnapshots(empty, { bookmarks: [{ surah: 1, ayah: 1, at: 1 }], review: { '1:1': { gap: 1, last: 1 } } });
  assert.equal(m.bookmarks.length, 1);
  assert.ok(m.review['1:1']);
  assert.deepEqual(mergeSnapshots(null, null).bookmarks, []);
});

test('after a sync writes storage, the next change keeps the synced items', async () => {
  const { bookmarks } = await import('../src/bookmarks.js');
  const { reviewSchedule } = await import('../src/review.js');
  const s = memory();
  const b = bookmarks(s);
  const r = reviewSchedule(s);
  b.toggle(1, 1, 1);
  writeSnapshot(mergeSnapshots(readSnapshot(s), { bookmarks: [{ surah: 2, ayah: 255, at: 9 }], review: { '2:255': { surah: 2, ayah: 255, gap: 1, due: 0, last: 5 } } }), s);
  b.toggle(112, 1, 10);
  r.record(1, 1, true, 20);
  assert.deepEqual(b.all().map((x) => `${x.surah}:${x.ayah}`).sort(), ['112:1', '1:1', '2:255']);
  assert.equal(r.count(), 2);
});
