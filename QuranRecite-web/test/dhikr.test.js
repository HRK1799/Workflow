import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { narratedOf, validGoal, filterItems, stepsOf, needsGoal, targetsOf, totalOf, startCount, tap, untap, counted, fraction, loadState, saveState, record,
  pushRecent, toggleFav, today, streak, dayKey } from '../src/dhikr.js';
import { SCENE_IDS, litCount } from '../src/dhikrscenes.js';

const data = JSON.parse(readFileSync(new URL('../src/dhikr.json', import.meta.url), 'utf8'));
const mem = () => { let raw = null; return { getItem: () => raw, setItem: (_k, x) => { raw = x; } }; };
const one = { id: 'a', ar: 'سُبْحَانَ اللَّهِ', tr: 'SubhanAllah', en: 'Glory be to Allah', n: 3 };
const free = { id: 'b', ar: 'x', tr: 'Astaghfirullah', en: 'I seek forgiveness', n: null };
const seq = { id: 'c', en: 'After salah', steps: [{ ar: 'a', n: 2 }, { ar: 'b', n: 1 }] };

test('every entry has a source, a known category and scene, and Arabic', () => {
  const cats = new Set(data.categories.map((c) => c.id));
  assert.ok(data.items.length >= 100);
  assert.equal(new Set(data.items.map((x) => x.id)).size, data.items.length);
  for (const it of data.items) {
    assert.ok(it.src, `${it.id} has a source`);
    assert.ok(cats.has(it.cat), `${it.id} category`);
    assert.ok(SCENE_IDS.includes(it.scene), `${it.id} scene`);
    assert.ok(it.en, `${it.id} meaning`);
    for (const s of stepsOf(it)) {
      assert.ok(s.ar, `${it.id} Arabic`);
      assert.ok(s.n === null || (Number.isInteger(s.n) && s.n > 0), `${it.id} count`);
    }
    if (it.quran) assert.match(it.ar, /﴿[٠-٩]+﴾/, `${it.id} ayah number`);
  }
});

test('search finds by transliteration, meaning and Arabic without harakat', () => {
  const items = [one, free, seq];
  assert.deepEqual(filterItems(items, { q: 'subhanallah' }).map((x) => x.id), ['a']);
  assert.deepEqual(filterItems(items, { q: 'Subhan Allah' }).map((x) => x.id), ['a']);
  assert.deepEqual(filterItems(items, { q: 'forgiveness' }).map((x) => x.id), ['b']);
  assert.deepEqual(filterItems(items, { q: 'سبحان' }).map((x) => x.id), ['a']);
  assert.equal(filterItems(data.items, { q: 'yunus' }).length > 0, true);
  assert.equal(filterItems(data.items, { cat: 'sleep' }).every((x) => x.cat === 'sleep'), true);
});

test('counting one phrase to its narrated count', () => {
  assert.equal(needsGoal(one), false);
  let c = startCount();
  let r = tap(c, one); c = r.c; assert.equal(c.n, 1); assert.equal(r.done, false);
  r = tap(c, one); c = r.c;
  r = tap(c, one); c = r.c; assert.equal(r.done, true); assert.equal(c.done, true); assert.equal(fraction(c, one), 1);
  const more = tap(c, one);
  assert.equal(more.extra, true, 'after finishing, a tap counts on as extra');
  assert.equal(more.c.done, true); assert.equal(more.c.extra, 1);
  assert.equal(counted(more.c, one), 4);
  assert.deepEqual(untap(more.c, one), c, 'undo takes back the extra count first');
  assert.deepEqual(untap(c, one), { step: 0, n: 2, done: false, extra: 0 });
});

test('a chosen count, and counting freely', () => {
  assert.equal(needsGoal(free), true);
  assert.deepEqual(targetsOf(free, 100), [100]);
  assert.equal(totalOf(free, 0), 0);
  let c = startCount();
  for (let i = 0; i < 40; i += 1) c = tap(c, free, 0).c;
  assert.equal(c.done, false);
  assert.equal(c.n, 40);
  assert.equal(fraction(c, free, 0), 7 / 33);
});

test('every one-phrase entry can count to a chosen number', () => {
  assert.equal(narratedOf(one), 3);
  assert.equal(narratedOf(free), null);
  assert.equal(narratedOf(seq), null);
  assert.deepEqual(targetsOf(one), [3], 'the narrated count by default');
  assert.deepEqual(targetsOf(one, 100), [100], 'the chosen count when chosen');
  assert.deepEqual(targetsOf(free), [33]);
  assert.deepEqual(targetsOf(seq, 100), [2, 1], 'a sequence keeps its narrated counts');
  let c = startCount();
  for (let i = 0; i < 7; i += 1) c = tap(c, one, 7).c;
  assert.equal(c.done, true);
  assert.equal(validGoal(250), true); assert.equal(validGoal(10000), false); assert.equal(validGoal(-1), false);
});

test('a sequence moves step by step', () => {
  assert.equal(totalOf(seq), 3);
  let c = startCount();
  c = tap(c, seq).c;
  const r = tap(c, seq);
  assert.equal(r.stepDone, true); assert.equal(r.done, false);
  assert.deepEqual(r.c, { step: 1, n: 0, done: false, extra: 0 });
  assert.equal(fraction(r.c, seq), 0, 'the picture starts again for the next step');
  assert.equal(fraction(c, seq), 1 / 2);
  assert.equal(tap(r.c, seq).done, true);
  assert.deepEqual(untap(r.c, seq), { step: 0, n: 1, done: false, extra: 0 }, 'undo goes back into the last step');
  assert.deepEqual(untap(startCount(), seq), startCount());
});

test('state: defaults, bad values, record, recent, favourites and the streak', () => {
  const m = mem();
  assert.deepEqual(loadState(m), { days: {}, goals: {}, scenes: {}, recent: [], fav: [], animations: true, haptics: true, sound: true, soundChosen: false });
  m.setItem('dhikr', JSON.stringify({ goals: { a: 7, b: 100, c: -1, d: 1.5, e: '9', f: 10000, g: 0 }, recent: [1, 'x'], animations: false }));
  assert.deepEqual(loadState(m).goals, { a: 7, b: 100, g: 0 });
  assert.deepEqual(loadState(m).recent, ['x']);
  assert.equal(loadState(m).animations, false);
  m.setItem('dhikr', JSON.stringify({ scenes: { a: 'fish', b: 3, c: '<x>' }, sound: true }));
  assert.deepEqual(loadState(m).scenes, { a: 'fish' });
  assert.equal(loadState(m).sound, true);
  m.setItem('dhikr', JSON.stringify({ sound: false }));
  assert.equal(loadState(m).sound, true, 'saved off before sound could be chosen: on');
  m.setItem('dhikr', JSON.stringify({ sound: false, soundChosen: true }));
  assert.equal(loadState(m).sound, false, 'turned off by the reciter: stays off');

  const d = (n) => new Date(2026, 0, n, 12);
  let s = loadState(mem());
  s = record(s, { id: 'a', taps: 3, finished: true }, d(10));
  s = record(s, { id: 'a', taps: 1, finished: true }, d(10));
  assert.deepEqual(today(s, d(10)), { taps: 4, done: ['a'] });
  s = record(s, { id: 'b', taps: 1 }, d(11));
  assert.equal(streak(s, d(11)), 2);
  assert.equal(streak(s, d(12)), 2, 'today not counted yet: yesterday still holds the streak');
  assert.equal(streak(s, d(13)), 0);
  s = pushRecent(pushRecent(pushRecent(s, 'a'), 'b'), 'a');
  assert.deepEqual(s.recent, ['a', 'b']);
  s = toggleFav(s, 'a'); assert.deepEqual(s.fav, ['a']);
  s = toggleFav(s, 'a'); assert.deepEqual(s.fav, []);
  const m2 = mem(); saveState(s, m2); assert.deepEqual(loadState(m2).days[dayKey(d(10))], { taps: 4, done: ['a'] });
});

test('scene pieces lit for a fraction', () => {
  assert.equal(litCount(0, 33), 0);
  assert.equal(litCount(1 / 33, 33), 1);
  assert.equal(litCount(0.5, 10), 5);
  assert.equal(litCount(1, 24), 24);
});
