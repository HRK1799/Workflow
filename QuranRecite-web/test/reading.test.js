import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadReading, stepSize, sizeLabel, SIZES } from '../src/reading.js';

const mem = (v) => ({ getItem: () => (v === undefined ? null : JSON.stringify(v)) });

test('reading preferences: defaults, limits and labels', () => {
  assert.deepEqual(loadReading(mem()), { size: 2, translation: true });
  assert.deepEqual(loadReading(mem({ size: 99, translation: false })), { size: SIZES.length - 1, translation: false });
  assert.deepEqual(loadReading(mem({ size: 'big' })), { size: 2, translation: true });
  let r = loadReading(mem());
  assert.equal(sizeLabel(r), '100%');
  r = stepSize(r, 1); assert.equal(sizeLabel(r), '115%');
  for (let i = 0; i < 10; i++) r = stepSize(r, 1);
  assert.equal(r.size, SIZES.length - 1);
  for (let i = 0; i < 10; i++) r = stepSize(r, -1);
  assert.equal(sizeLabel(r), '80%');
});
