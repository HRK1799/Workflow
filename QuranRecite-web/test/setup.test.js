import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSetup, saveSetup, shouldOffer, toggleFocus, suggestedReminders, suggestedGoal, goalLabel, landingTab } from '../src/setup.js';

const mem = (v) => {
  let raw = v === undefined ? null : JSON.stringify(v);
  return { getItem: () => raw, setItem: (_k, x) => { raw = x; } };
};

test('setup: defaults, bad values and a round trip', () => {
  assert.deepEqual(loadSetup(mem()), { done: false, dismissed: false, focus: [], dailyGoal: 0 });
  assert.deepEqual(loadSetup(mem({ focus: ['pray', 'nope'], dailyGoal: 7, done: 'yes' })), { done: false, dismissed: false, focus: ['pray'], dailyGoal: 0 });
  const m = mem();
  saveSetup({ done: true, dismissed: false, focus: ['recite'], dailyGoal: 3 }, m);
  assert.deepEqual(loadSetup(m), { done: true, dismissed: false, focus: ['recite'], dailyGoal: 3 });
});

test('setup is offered only to new visitors who have not finished or dismissed it', () => {
  const s = loadSetup(mem());
  assert.equal(shouldOffer(s, false), true);
  assert.equal(shouldOffer(s, true), false);
  assert.equal(shouldOffer({ ...s, done: true }, false), false);
  assert.equal(shouldOffer({ ...s, dismissed: true }, false), false);
});

test('focus toggles and what it suggests', () => {
  let s = loadSetup(mem());
  s = toggleFocus(s, 'pray'); s = toggleFocus(s, 'habits');
  assert.deepEqual(s.focus, ['pray', 'habits']);
  s = toggleFocus(s, 'pray');
  assert.deepEqual(s.focus, ['habits']);
  assert.deepEqual(suggestedReminders([]), { salat: true, adhkar: false, water: false });
  assert.deepEqual(suggestedReminders(['habits']), { salat: false, adhkar: true, water: true });
  assert.deepEqual(suggestedReminders(['pray', 'recite']), { salat: true, adhkar: false, water: false });
  assert.equal(suggestedGoal(['memorise']), 3);
  assert.equal(suggestedGoal(['pray']), 0);
  assert.equal(goalLabel(0), 'No goal');
  assert.equal(goalLabel(1), '1 take a day');
  assert.equal(goalLabel(5), '5 takes a day');
  assert.equal(landingTab(['pray', 'recite']), 'recite');
  assert.equal(landingTab(['habits']), 'home');
});
