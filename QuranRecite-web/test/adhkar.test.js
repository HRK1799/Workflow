import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADHKAR, adhkarAlarms, setForNow, playsFor, AFTER_PRAYER_MIN } from '../src/adhkar.js';
import { buildSchedule, loadSettings } from '../src/reminders.js';

const at = (h, m = 0) => new Date(2026, 10, 29, h, m);
const day = { prayers: [
  { name: 'Fajr', start: at(5, 20), end: at(6, 40) },
  { name: 'Dhuhr', start: at(12, 5), end: at(15, 30) },
  { name: 'Asr', start: at(15, 30), end: at(17, 20) },
] };

test('the adhkar come unchanged from the source: 24, each with text, translation, count and https audio', () => {
  assert.equal(ADHKAR.length, 24);
  assert.equal(ADHKAR[0].id, 75);
  for (const d of ADHKAR) {
    assert.ok(d.ar && d.en && d.translit, `dhikr ${d.id}`);
    assert.ok(d.repeat >= 1);
    assert.match(d.audio, /^https:\/\/www\.hisnmuslim\.com\/audio\/ar\/\d+\.mp3$/);
  }
});

test('alarms after Fajr and Asr, at a set time, or off', () => {
  const s = { morning: 'prayer', evening: 'time', eveningTime: '17:45' };
  assert.deepEqual(adhkarAlarms(at(0), s, day), [
    { set: 'morning', at: at(5, 20).getTime() + AFTER_PRAYER_MIN * 60000 },
    { set: 'evening', at: at(17, 45).getTime() },
  ]);
  assert.deepEqual(adhkarAlarms(at(0), { morning: 'off', evening: 'prayer' }, null), [], 'no prayer times: no after-prayer alarm');
});

test('morning until Dhuhr, then evening', () => {
  assert.equal(setForNow(at(9).getTime(), day), 'morning');
  assert.equal(setForNow(at(12, 30).getTime(), day), 'evening');
  assert.equal(setForNow(at(11).getTime(), null), 'morning');
});

test('plays: once each, or the full count', () => {
  const tasbih = ADHKAR.find((d) => d.repeat === 100);
  assert.equal(playsFor(tasbih, 'once'), 1);
  assert.equal(playsFor(tasbih, 'count'), 100);
});

test('adhkar alarms join the reminder schedule', () => {
  const store = { getItem: () => JSON.stringify({ adhkar: { on: true, morning: 'time', morningTime: '06:30', evening: 'off' } }) };
  const s = loadSettings(store);
  const r = buildSchedule(at(0).getTime(), s, () => day, 24);
  assert.deepEqual(r.map((x) => [x.kind, x.set, new Date(x.at).getHours(), new Date(x.at).getMinutes()]), [['adhkar', 'morning', 6, 30]]);
  assert.equal(r[0].title, 'Morning adhkar');
});
