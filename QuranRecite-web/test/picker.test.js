import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchSurahs, pushRecent } from '../src/picker.js';

test('surahs are found by number or by name, with or without the article', () => {
  assert.equal(searchSurahs('').length, 114);
  assert.deepEqual(searchSurahs('67').map((s) => s.n), [67]);
  assert.equal(searchSurahs('1')[0].n, 1);
  assert.equal(searchSurahs('mulk')[0].name, 'Al-Mulk');
  assert.equal(searchSurahs('al-mulk')[0].name, 'Al-Mulk');
  assert.equal(searchSurahs('Baqara')[0].n, 2);
  assert.equal(searchSurahs('kahf')[0].n, 18);
  assert.deepEqual(searchSurahs('zzzz'), []);
});

test('recent ayat: newest first, no duplicates, limited', () => {
  let r = [];
  for (const a of [[1, 1], [67, 1], [1, 1], [2, 255]]) r = pushRecent(r, { surah: a[0], ayah: a[1] }, 3);
  assert.deepEqual(r, [{ surah: 2, ayah: 255 }, { surah: 1, ayah: 1 }, { surah: 67, ayah: 1 }]);
  assert.deepEqual(pushRecent(null, { surah: 3, ayah: 1 }), [{ surah: 3, ayah: 1 }]);
});
