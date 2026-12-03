import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streakMessage, reached } from '../src/celebrate.js';

test('streak messages, with milestones', () => {
  assert.equal(streakMessage(1), null);
  assert.equal(streakMessage(3), 'Day 3 in a row. Keep it going!');
  assert.match(streakMessage(7), /week/);
  assert.match(streakMessage(30), /month/);
  assert.equal(streakMessage(20), '20 days in a row. MashaAllah!');
});

test('a target is reached only once, when it is crossed', () => {
  assert.equal(reached(1800, 2000, 2000), true);
  assert.equal(reached(2000, 2200, 2000), false);
  assert.equal(reached(400, 600, 2000), false);
  assert.equal(reached(0, 1, 0), false);
});
