import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyAyah, ayahAt, TOTAL_AYAT } from '../src/daily.js';
import { reviewSchedule } from '../src/review.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const DAY = 86400000;
const T0 = new Date(2026, 10, 28, 9).getTime();

test('ayahAt maps the 6,236 ayat to surah and ayah', () => {
  assert.deepEqual(ayahAt(1), { surah: 1, ayah: 1 });
  assert.deepEqual(ayahAt(8), { surah: 2, ayah: 1 });
  assert.deepEqual(ayahAt(TOTAL_AYAT), { surah: 114, ayah: 6 });
});

test('the Daily Ayah visits every ayah once in 6,236 days', () => {
  const seen = new Set();
  for (let i = 0; i < TOTAL_AYAT; i++) {
    const { surah, ayah } = dailyAyah(new Date(2026, 0, 1 + i));
    seen.add(`${surah}:${ayah}`);
  }
  assert.equal(seen.size, TOTAL_AYAT);
  assert.deepEqual(dailyAyah(new Date(2026, 5, 1, 1)), dailyAyah(new Date(2026, 5, 1, 23)), 'the same all day');
});

test('review: clear takes double the gap, differences bring it back tomorrow', () => {
  const r = reviewSchedule(memory());
  assert.equal(r.record(112, 1, true, T0).gap, 1);
  assert.equal(r.due(T0).length, 0);
  assert.deepEqual(r.due(T0 + DAY).map((x) => x.ayah), [1]);
  assert.equal(r.record(112, 1, true, T0 + DAY).gap, 2);
  assert.equal(r.record(112, 1, true, T0 + 3 * DAY).gap, 4);
  assert.equal(r.record(112, 1, false, T0 + 7 * DAY).gap, 1);
  r.record(1, 1, false, T0);
  assert.deepEqual(r.due(T0 + 8 * DAY).map((x) => `${x.surah}:${x.ayah}`), ['1:1', '112:1']);
});
