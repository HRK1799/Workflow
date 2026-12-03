import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prayerNow, countdown, dueToday, continueAt, hijriDate } from '../src/home.js';

const at = (h, m = 0, day = 3) => new Date(2026, 11, day, h, m).getTime();
const dayFor = (d) => {
  const t = (h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  return { prayers: [
    { name: 'Fajr', start: t(5, 30), end: t(6, 50) }, { name: 'Dhuhr', start: t(12, 15), end: t(15, 30) },
    { name: 'Asr', start: t(15, 30), end: t(17, 40) }, { name: 'Maghrib', start: t(17, 40), end: t(19, 0) },
    { name: 'Isha', start: t(19, 0), end: new Date(t(5, 30).getTime() + 86400000) },
  ] };
};

test('the prayer now and the next, across midnight', () => {
  let r = prayerNow(at(13), dayFor);
  assert.equal(r.current.name, 'Dhuhr'); assert.equal(r.next.name, 'Asr');
  r = prayerNow(at(9), dayFor);
  assert.equal(r.current, null); assert.equal(r.next.name, 'Dhuhr');
  r = prayerNow(at(21), dayFor);
  assert.equal(r.current.name, 'Isha'); assert.equal(r.next.name, 'Fajr'); assert.equal(r.next.start.getDate(), 4);
  r = prayerNow(at(2), dayFor);
  assert.equal(r.current.name, 'Isha', 'last night’s Isha runs until Fajr'); assert.equal(r.next.name, 'Fajr'); assert.equal(r.next.start.getDate(), 3);
  assert.equal(prayerNow(at(9), () => null), null);
});

test('the countdown reads naturally', () => {
  assert.equal(countdown(72 * 60000), 'in 1 h 12 min');
  assert.equal(countdown(120 * 60000), 'in 2 h');
  assert.equal(countdown(4.2 * 60000), 'in 5 min');
  assert.equal(countdown(0), 'now');
});

test('what is due: open items first, water only when tracked', () => {
  const items = dueToday({ adhkarSet: 'evening', adhkarDone: true, waterMl: 600, waterGoalMl: 2000, waterOn: true, reviewDue: 2, takesToday: 1, goal: 3 });
  assert.deepEqual(items.map((x) => x.id), ['review', 'goal', 'water', 'adhkar']);
  assert.equal(items[0].detail, '2 ayat to revise');
  assert.equal(items[1].detail, '1 of 3 takes');
  assert.equal(items[2].detail, '0.6 of 2 L');
  assert.equal(items[3].title, 'Evening adhkar');
  const plain = dueToday({ adhkarSet: 'morning', adhkarDone: false, waterMl: 0, waterGoalMl: 2000, waterOn: false, reviewDue: 0, takesToday: 0, goal: 0 });
  assert.deepEqual(plain.map((x) => x.id), ['adhkar']);
});

test('continue where you left off', () => {
  assert.deepEqual(continueAt({ surah: '67', ayah: '5' }, true), { surah: 67, ayah: 5, label: 'Continue reciting' });
  assert.deepEqual(continueAt(null, false), { surah: 1, ayah: 1, label: 'Start your first recitation' });
});

test('the Hijri date, when the browser has the calendar', () => {
  const h = hijriDate(at(12));
  assert.ok(h === '' || /1448/.test(h), h);
});
