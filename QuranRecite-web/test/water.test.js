import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLASS_ML, waterPlan, logGlass, undoGlass, today, dayKey } from '../src/water.js';
import { clockAlarms, shortcutUrl, DEFAULTS } from '../src/reminders.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('each reminder is one 200 ml glass; the plan says how far the schedule gets toward the target', () => {
  assert.equal(GLASS_ML, 200);
  assert.deepEqual(waterPlan({ everyMin: 120, from: '08:00', to: '22:00' }, 2000), { count: 8, ml: 1600, goalMl: 2000, glassesForGoal: 10, short: 400 });
  assert.equal(waterPlan({ everyMin: 90, from: '07:00', to: '22:00' }, 2000).short, 0);
});

test('glasses are logged per day, with an optional photo, and can be undone', () => {
  const s = mem();
  const at = new Date(2026, 11, 2, 9).getTime();
  logGlass({ at, via: 'reminder' }, s);
  logGlass({ at: at + 1000, photo: 'data:image/jpeg;base64,xx', via: 'photo' }, s);
  logGlass({ at: at - 86400000 }, s); // yesterday
  let t = today(s, at);
  assert.equal(t.ml, 400); assert.equal(t.glasses, 2); assert.equal(t.entries[1].photo, 'data:image/jpeg;base64,xx');
  undoGlass(s, at);
  t = today(s, at);
  assert.equal(t.ml, 200);
  assert.equal(dayKey(new Date(at)), '2026-12-02');
});

test('Clock alarms: only Easy reminders still ahead today, one per time', () => {
  const at = (h, m = 0) => new Date(2026, 11, 2, h, m);
  const day = { prayers: [{ name: 'Fajr', start: at(5, 20), end: at(6, 40) }, { name: 'Asr', start: at(15, 30), end: at(17, 20) }, { name: 'Isha', start: at(19, 0), end: at(23, 0) }] };
  const settings = {
    salat: { ...DEFAULTS.salat, on: true, level: 'easy' },
    water: { ...DEFAULTS.water, on: true, level: 'medium', from: '08:00', to: '20:00', everyMin: 120 },
    adhkar: { ...DEFAULTS.adhkar, on: true, morning: 'prayer', evening: 'prayer' },
    pausedUntil: {},
  };
  const a = clockAlarms(at(12).getTime(), settings, () => day);
  assert.deepEqual(a.map((x) => x.time), ['15:30', '15:45', '19:00'], 'Asr, evening adhkar 15 min later, Isha; no Medium water, no "ends in"');
  assert.equal(a[1].label, 'Evening adhkar');
  assert.equal(shortcutUrl(a), 'shortcuts://run-shortcut?name=Quran%20Recite%20Alarms&input=text&text=15%3A30%0A15%3A45%0A19%3A00');
});
