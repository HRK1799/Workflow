import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarks } from '../src/bookmarks.js';
import { progress, streak, dayKey } from '../src/progress.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const DAY = 86400000;
const NOON = new Date(2026, 10, 28, 12).getTime();

test('bookmarks toggle, newest first, and persist', () => {
  const s = memory();
  const b = bookmarks(s);
  assert.equal(b.toggle(112, 1, 1), true);
  assert.equal(b.toggle(1, 5, 2), true);
  assert.deepEqual(b.all().map((x) => `${x.surah}:${x.ayah}`), ['1:5', '112:1']);
  assert.equal(bookmarks(s).has(112, 1), true);
  assert.equal(b.toggle(112, 1), false);
  b.remove(1, 5);
  assert.deepEqual(bookmarks(s).all(), []);
});

test('streak counts consecutive days, today or up to yesterday', () => {
  const days = [dayKey(NOON - 2 * DAY), dayKey(NOON - DAY), dayKey(NOON)];
  assert.equal(streak(days, NOON), 3);
  assert.equal(streak(days.slice(0, 2), NOON), 2); // today not practised yet: the streak still stands
  assert.equal(streak([dayKey(NOON - 3 * DAY)], NOON), 0);
  assert.equal(streak([], NOON), 0);
});

test('progress counts takes today and clear ayat once', () => {
  const s = memory();
  const p = progress(s);
  p.addTake({ surah: 112, ayah: 1, clear: true }, NOON);
  p.addTake({ surah: 112, ayah: 1, clear: true }, NOON + 1000);
  p.addTake({ surah: 112, ayah: 2 }, NOON + 2000);
  assert.deepEqual(progress(s).summary(NOON), { streak: 1, today: 3, clear: 1 });
  assert.equal(progress(s).isClear(112, 1), true);
  assert.deepEqual(progress(s).summary(NOON + DAY), { streak: 1, today: 0, clear: 1 });
});
