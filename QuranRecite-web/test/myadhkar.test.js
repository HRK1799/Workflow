import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadMine, saveMine, checkRange, checkBundle, refOf, ayatOf, countOf, makeMine, MAX_AYAT } from '../src/myadhkar.js';
import { needItems, bundleItems, readSeconds, hisnAudio } from '../src/readerlist.js';
import { targetsOf, narratedOf } from '../src/dhikr.js';

const mem = () => { let raw = null; return { getItem: () => raw, setItem: (_k, x) => { raw = x; } }; };
const data = JSON.parse(readFileSync(new URL('../src/dhikr.json', import.meta.url), 'utf8'));
const byId = (id) => data.items.find((x) => x.id === id);

test('a range is checked against its surah, and a bundle against its size', () => {
  assert.equal(checkRange({ surah: 2, from: 255, to: 257 }), '');
  assert.match(checkRange({ surah: 0, from: 1, to: 1 }), /surah/);
  assert.match(checkRange({ surah: 112, from: 5, to: 5 }), /1 to 4/);
  assert.match(checkRange({ surah: 2, from: 10, to: 9 }), /10 to 286/);
  assert.equal(checkBundle({ parts: [{ surah: 2, from: 255, to: 255 }, { surah: 112, from: 1, to: 4 }], n: 3 }), '');
  assert.match(checkBundle({ parts: [] }), /at least one/);
  assert.match(checkBundle({ parts: [{ surah: 2, from: 1, to: 40 }, { surah: 3, from: 1, to: 40 }] }), new RegExp(`at most ${MAX_AYAT}.*80`));
  assert.match(checkBundle({ parts: [{ surah: 1, from: 1, to: 7 }], n: 0 }), /whole number/);
});

test('a bundle of ayat from two surahs: in the counter with the chosen count, and in the reader ayah by ayah', () => {
  const parts = [{ surah: 2, from: 285, to: 286 }, { surah: 112, from: 1, to: 1 }];
  assert.deepEqual(ayatOf(parts), [{ s: 2, a: 285 }, { s: 2, a: 286 }, { s: 112, a: 1 }]);
  assert.equal(countOf(parts), 3);
  const texts = [{ arabic: 'ا', translation: 'One.' }, { arabic: 'ب', translation: 'Two.' }, { arabic: 'ج', translation: 'Three.' }];
  const it = makeMine({ parts, n: 7 }, texts, 36);
  assert.equal(it.id, 'my-10');
  assert.equal(it.name, 'Al-Baqarah 2:285–286 · Al-Ikhlas 112:1');
  assert.equal(it.ar, 'ا ﴿٢٨٥﴾ ب ﴿٢٨٦﴾ ج ﴿١﴾');
  assert.equal(it.en, '(2:285) One. (2:286) Two. (112:1) Three.');
  assert.equal(it.src, 'Quran 2:285–286, 112:1');
  assert.equal(narratedOf(it), null);
  assert.deepEqual(targetsOf(it, it.goal), [7]);
  const items = bundleItems(it.ayat, 'Husary_128kbps');
  assert.equal(items.length, 3);
  assert.deepEqual(items[2], { ar: 'ج ﴿١﴾', translit: '', en: 'Three.', repeat: 1, audio: ['https://everyayah.com/data/Husary_128kbps/112001.mp3'], ref: 'Al-Ikhlas 112:1', when: '' });
  const free = makeMine({ parts: [{ surah: 112, from: 1, to: 1 }], name: '  Al-Ikhlas  ' }, [texts[0]]);
  assert.equal(free.name, 'Al-Ikhlas');
  assert.equal(free.en, 'One.');
  assert.deepEqual(targetsOf(free, free.goal), [0]); // no limit
  assert.equal(refOf(112, 1, 1), 'Al-Ikhlas 112:1');
});

test('bundles are kept; one saved before bundles reads as one part; anything else in storage is ignored', () => {
  const s = mem();
  assert.deepEqual(loadMine(s), []);
  saveMine([{ id: 'my-1', name: 'x', range: { surah: 2, from: 255, to: 255 } }, { id: 'pr-subhanallah' }, null], s);
  const got = loadMine(s);
  assert.deepEqual(got.map((x) => x.id), ['my-1']);
  assert.deepEqual(got[0].parts, [{ surah: 2, from: 255, to: 255 }]);
  assert.deepEqual(loadMine({ getItem: () => '{bad' }), []);
});

test('a need plays its duas: Hisn al-Muslim recordings, the reciter for Quranic ones, parts of a sequence in turn', () => {
  const items = needItems(['hl-asal', 'hl-pain', 'hl-fatihah', 'pq-ayyub', 'hl-jibril'].map(byId), 'Alafasy_128kbps');
  assert.deepEqual(items[0].audio, [hisnAudio(148)]);
  assert.equal(items[0].repeat, 7);
  assert.equal(items[1].repeat, 3); // Bismillah ×3, then …
  assert.equal(items[2].repeat, 7);
  assert.deepEqual(items[2].audio, [hisnAudio(243)]);
  assert.equal(items[3].audio.length, 7);
  assert.equal(items[3].audio[0], 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3');
  assert.match(items[4].note, /whole ayah/);
  assert.deepEqual(items[5].audio, []); // not in Hisn al-Muslim: shown to read
  assert.ok(readSeconds(items[5]) >= 4 && readSeconds(items[5]) <= 40);
});

test('every need lists entries that exist, each with its source; recordings are only of that same dua', () => {
  const ids = new Set(data.items.map((x) => x.id));
  assert.ok(data.needs.length >= 10);
  for (const n of data.needs) {
    assert.ok(n.items.length > 0, n.id);
    for (const id of n.items) {
      assert.ok(ids.has(id), `${n.id}: ${id}`);
      assert.ok(byId(id).src, id);
    }
  }
  assert.equal(byId('pr-hawqala').hisn, undefined, 'a short phrase inside a longer Hisn dua gets no recording');
  assert.equal(byId('hl-la-bas').hisn, 147);
});
