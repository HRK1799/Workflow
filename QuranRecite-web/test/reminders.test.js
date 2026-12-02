import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule, nextSalatStart, allowedActions, DEFAULTS } from '../src/reminders.js';
import { prayerDay } from '../src/prayer.js';

const days = (d) => prayerDay(d, 24.8607, 67.0011, { method: 'Karachi', offset: () => 5 });
const NOON = new Date(2026, 10, 28, 12, 0).getTime(); // in the test machine's zone; days() pins Karachi's offset
const on = (over = {}) => ({ salat: { ...DEFAULTS.salat, on: true, ...over.salat }, water: { ...DEFAULTS.water, ...over.water }, pausedUntil: over.pausedUntil ?? {} });

test('salat: a reminder at each start and 30 minutes before each end, only ahead', () => {
  const r = buildSchedule(NOON, on(), days, 24);
  assert.ok(r.length >= 8 && r.length <= 10, `got ${r.length}`);
  assert.ok(r.every((x) => x.at > NOON && x.at <= NOON + 24 * 3600000));
  assert.ok(r.every((x, i) => i === 0 || r[i - 1].at <= x.at), 'sorted');
  const fajr = r.filter((x) => x.prayer === 'Fajr');
  assert.match(fajr[0].title, /Time for Fajr|Fajr ends/);
});

test('salat: switched-off prayers and follow-ups are left out', () => {
  const r = buildSchedule(NOON, on({ salat: { prayers: { Fajr: true, Dhuhr: false, Asr: false, Maghrib: false, Isha: false }, followUp: false } }), days, 48);
  assert.ok(r.length >= 1 && r.every((x) => x.prayer === 'Fajr' && /Time for/.test(x.title)));
});

test('water: every 2 hours from 08:00 to 22:00, and paused until the next salat', () => {
  const morning = new Date(2026, 10, 28, 7, 0).getTime();
  const s = on({ salat: { on: false }, water: { on: true, everyMin: 120, from: '08:00', to: '22:00' } });
  const today = buildSchedule(morning, s, days, 16).map((x) => new Date(x.at).getHours());
  assert.deepEqual(today, [8, 10, 12, 14, 16, 18, 20, 22]);
  const paused = buildSchedule(morning, { ...s, pausedUntil: { water: new Date(2026, 10, 28, 13, 0).getTime() } }, days, 16);
  assert.equal(new Date(paused[0].at).getHours(), 14);
});

test('next salat start, and what each level allows', () => {
  const n = nextSalatStart(NOON, days);
  assert.ok(n > NOON && n - NOON < 12 * 3600000);
  assert.deepEqual(allowedActions('salat', 'easy'), ['snooze', 'off', 'done']);
  assert.deepEqual(allowedActions('salat', 'medium'), ['recite']);
  assert.deepEqual(allowedActions('water', 'medium'), ['photo']);
  assert.deepEqual(allowedActions('water', 'medium', true), ['upload'], 'Medium water: the photo is submitted, no snooze');
  assert.deepEqual(allowedActions('salat', 'medium', true), ['snooze', 'off', 'done']);
});
