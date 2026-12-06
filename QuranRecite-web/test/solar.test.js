import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, RINGS, ringRadius, slotAt, place, complete, loadPlaced, savePlaced, shuffled } from '../src/solar.js';

const mem = () => { let raw = null; return { getItem: () => raw, setItem: (_k, x) => { raw = x; } }; };

test('the Sun and eight planets, one per ring', () => {
  assert.equal(BODIES.length, 9);
  assert.deepEqual(BODIES.filter((b) => b.ring !== null).map((b) => b.ring).sort(), [...Array(RINGS).keys()]);
});

test('a point maps to the middle, the nearest ring, or nothing', () => {
  assert.equal(slotAt(0, 0), 'sun');
  assert.equal(slotAt(ringRadius(0), 0), 0);
  assert.equal(slotAt(0, ringRadius(5) + 6), 5);
  assert.equal(slotAt(-ringRadius(7), 0), 7);
  assert.equal(slotAt(500, 0), null);
});

test('the right place is kept, a wrong one gets a hint', () => {
  let r = place([], 'sun', 'sun');
  assert.ok(r.ok); assert.deepEqual(r.placed, ['sun']);
  r = place(['sun'], 'earth', 2);
  assert.ok(r.ok); assert.deepEqual(r.placed, ['sun', 'earth']);
  r = place(['sun'], 'earth', 5);
  assert.ok(!r.ok); assert.match(r.hint, /closer to the Sun/); assert.deepEqual(r.placed, ['sun']);
  assert.match(place([], 'neptune', 1).hint, /further from the Sun/);
  assert.match(place([], 'sun', 3).hint, /middle/);
  assert.match(place([], 'mars', 'sun').hint, /planet/);
  assert.match(place(['jupiter'], 'mars', 4).hint, /Jupiter is already/);
  assert.equal(place([], 'mars', null).ok, false);
});

test('complete once all nine are placed', () => {
  let placed = [];
  for (const b of BODIES) placed = place(placed, b.id, b.ring ?? 'sun').placed;
  assert.ok(complete(placed));
  assert.ok(!complete(placed.slice(1)));
});

test('the build is saved and unknown ids dropped', () => {
  const s = mem();
  savePlaced(['sun', 'earth'], s);
  assert.deepEqual(loadPlaced(s), ['sun', 'earth']);
  s.setItem('solarPlaced', JSON.stringify(['sun', 'pluto', 'sun']));
  assert.deepEqual(loadPlaced(s), ['sun']);
  s.setItem('solarPlaced', '{bad');
  assert.deepEqual(loadPlaced(s), []);
});

test('the tray holds every body once', () => {
  assert.deepEqual(shuffled(() => 0.3).sort(), BODIES.map((b) => b.id).sort());
});
