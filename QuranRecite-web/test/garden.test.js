import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, tally, describe, hit, growth, ageDays, streamY, plantOf, TOP, BOTTOM, GW, MAX_SHOWN } from '../src/garden.js';
import { loadState, record, DEFAULT_STATE } from '../src/dhikr.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const CATS = { a: 'after-salah', f: 'forgiveness', m: 'morning-evening' };
const catOf = (id) => CATS[id];

test('finishing a dhikr plants once a day; taps alone plant nothing', () => {
  let s = { ...DEFAULT_STATE };
  const d1 = new Date(2026, 11, 5, 9), d2 = new Date(2026, 11, 6, 9);
  s = record(s, { id: 'a', taps: 10 }, d1);
  assert.deepEqual(s.garden, []);
  s = record(s, { id: 'a', taps: 1, finished: true }, d1);
  s = record(s, { id: 'a', taps: 1, finished: true }, d1);
  assert.deepEqual(s.garden, [{ id: 'a', d: '2026-12-05' }], 'the same dhikr twice in a day plants once');
  s = record(s, { id: 'a', taps: 1, finished: true }, d2);
  s = record(s, { id: 'f', taps: 1, finished: true }, d2);
  assert.equal(s.garden.length, 3);
});

test('a garden kept on the phone: checked on load, and planted from past days the first time', () => {
  const m = mem();
  m.setItem('dhikr', JSON.stringify({ days: { '2026-12-01': { taps: 40, done: ['a', 'f'] }, '2026-11-30': { taps: 3, done: ['m'] } } }));
  assert.deepEqual(loadState(m).garden, [{ id: 'm', d: '2026-11-30' }, { id: 'a', d: '2026-12-01' }, { id: 'f', d: '2026-12-01' }]);
  m.setItem('dhikr', JSON.stringify({ garden: [{ id: 'a', d: '2026-12-01', x: 1 }, { id: 3, d: '2026-12-01' }, { id: 'a', d: 'today' }, null], days: { '2026-12-01': { done: ['f'] } } }));
  assert.deepEqual(loadState(m).garden, [{ id: 'a', d: '2026-12-01' }], 'a kept garden is not planted again from the days');
});

test('layout: steady places, on land or on the stream, back to front', () => {
  const entries = [{ id: 'a', d: '2026-12-01' }, { id: 'f', d: '2026-12-02' }, { id: 'm', d: '2026-12-06' }, { id: 'x', d: '2026-12-06' }, { id: 'a', d: '2026-12-01' }];
  const one = layout(entries, catOf, '2026-12-06');
  assert.deepEqual(layout(entries, catOf, '2026-12-06'), one, 'the same garden every time');
  assert.equal(one.length, 4, 'unknown dhikr left out');
  assert.notDeepEqual([one[0].x, one[0].y], [one[1].x, one[1].y]);
  for (const it of one) {
    assert.ok(it.x >= 0 && it.x <= GW);
    if (it.kind === 'lily') assert.ok(Math.abs(it.y - streamY(it.x)) <= 6, 'a lily floats on the stream');
    else { assert.ok(it.y >= TOP && it.y <= BOTTOM + 4); assert.ok(Math.abs(it.y - streamY(it.x)) >= 13, 'not in the water'); }
  }
  assert.deepEqual(one.map((i) => i.y), [...one.map((i) => i.y)].sort((a, b) => a - b));
  const olive = one.find((i) => i.kind === 'olive');
  assert.equal(olive.age, 5); assert.equal(olive.grow, 1);
  assert.equal(one.find((i) => i.kind === 'sunflower').grow, 0.4, 'planted today: a sprout');
  assert.equal(layout(Array.from({ length: 300 }, (_, i) => ({ id: 'a', d: '2026-12-01', i })), catOf, '2026-12-06').length, MAX_SHOWN);
  const h = hit(one, olive.x, olive.y - 10);
  assert.equal(h.kind, 'olive');
  assert.equal(hit(one, -50, -50), null);
});

test('growth, ages and words', () => {
  assert.equal(ageDays('2026-11-30', '2026-12-02'), 2);
  assert.equal(ageDays('2026-12-31', '2027-01-01'), 1);
  assert.deepEqual([growth(0), growth(1), growth(2), growth(9)], [0.4, 0.7, 1, 1]);
  assert.equal(plantOf('salawat'), 'rose');
  const t = tally([{ id: 'a', d: 'x' }, { id: 'a', d: 'y' }, { id: 'f', d: 'y' }, { id: 'zz', d: 'y' }], catOf);
  assert.deepEqual(t, [['olive', 2], ['lily', 1]]);
  assert.equal(describe(t), '2 olive trees and a water lily');
  assert.equal(describe([['rose', 1]]), 'a rose');
  assert.equal(describe([]), '');
});
