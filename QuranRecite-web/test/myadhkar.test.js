import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadMine, saveMine, checkRange, refOf, makeMine, MAX_AYAT } from '../src/myadhkar.js';
import { targetsOf, narratedOf } from '../src/dhikr.js';

const mem = () => { let raw = null; return { getItem: () => raw, setItem: (_k, x) => { raw = x; } }; };
const data = JSON.parse(readFileSync(new URL('../src/dhikr.json', import.meta.url), 'utf8'));

test('a range is checked against the surah', () => {
  assert.equal(checkRange({ surah: 2, from: 255, to: 257 }), '');
  assert.equal(checkRange({ surah: 112, from: 1, to: 4, n: 3 }), '');
  assert.match(checkRange({ surah: 0, from: 1, to: 1 }), /surah/);
  assert.match(checkRange({ surah: 112, from: 5, to: 5 }), /1 to 4/);
  assert.match(checkRange({ surah: 2, from: 10, to: 9 }), /10 to 286/);
  assert.match(checkRange({ surah: 2, from: 1, to: MAX_AYAT + 1 }), /at most/);
  assert.match(checkRange({ surah: 1, from: 1, to: 7, n: 0 }), /whole number/);
});

test('an entry built from a range opens in the counter with the chosen count, not a narrated one', () => {
  const texts = [{ arabic: 'ا', translation: 'One.' }, { arabic: 'ب', translation: 'Two.' }];
  const it = makeMine({ surah: 2, from: 285, to: 286, n: 7, name: '' }, texts, 36);
  assert.equal(it.id, 'my-10');
  assert.equal(it.name, 'Al-Baqarah 2:285–286');
  assert.equal(it.ar, 'ا ﴿٢٨٥﴾ ب ﴿٢٨٦﴾');
  assert.equal(it.en, '(285) One. (286) Two.');
  assert.equal(it.src, 'Quran 2:285–286');
  assert.equal(narratedOf(it), null);
  assert.deepEqual(targetsOf(it, it.goal), [7]);
  const free = makeMine({ surah: 112, from: 1, to: 1, name: '  Al-Ikhlas  ' }, [texts[0]]);
  assert.equal(free.name, 'Al-Ikhlas');
  assert.equal(free.en, 'One.');
  assert.deepEqual(targetsOf(free, free.goal), [0]); // no limit
  assert.equal(refOf(112, 1, 1), 'Al-Ikhlas 112:1');
});

test('my adhkar are kept, and anything else in storage is ignored', () => {
  const s = mem();
  assert.deepEqual(loadMine(s), []);
  saveMine([{ id: 'my-1', name: 'x' }, { id: 'pr-subhanallah' }, null], s);
  assert.deepEqual(loadMine(s).map((x) => x.id), ['my-1']);
  assert.deepEqual(loadMine({ getItem: () => '{bad' }), []);
});

test('every need lists entries that exist, each with its source', () => {
  const ids = new Set(data.items.map((x) => x.id));
  assert.ok(data.needs.length >= 10);
  for (const n of data.needs) {
    assert.ok(n.items.length > 0, n.id);
    for (const id of n.items) {
      assert.ok(ids.has(id), `${n.id}: ${id}`);
      assert.ok(data.items.find((x) => x.id === id).src, id);
    }
  }
  assert.ok(data.needs.some((n) => n.id === 'illness'));
});
