import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istNow, clock, toHHMM, dayTimes, nextJamaat, planned, isStale, networkArea, withoutNetwork, parsePlace, maghribMin } from '../src/masjidtimes.js';
import { distanceKm } from '../src/masjids.js';
import { TEXT, setLang, t, say, dateText } from '../src/masjidtext.js';

const TIMES = { fajr: '06:15', dhuhr: '13:15', asr: '16:45', maghrib: { after: 5 }, isha: '20:00', jumuah: ['13:30', '14:15'] };
const at = (s) => Date.parse(`${s}+05:30`);
const m = { lat: 18.5204, lng: 73.8567, times: TIMES, next: null, confirmedAt: at('2026-12-20T08:00') };

test('India time, whatever the phone\'s zone', () => {
  assert.deepEqual(istNow(Date.parse('2026-12-24T18:29:00Z')), { date: '2026-12-24', min: 1439, weekday: 4 });
  assert.deepEqual(istNow(Date.parse('2026-12-24T18:30:00Z')), { date: '2026-12-25', min: 0, weekday: 5 });
  assert.equal(clock(0), '12:00 AM'); assert.equal(clock(750), '12:30 PM'); assert.equal(toHHMM(65), '01:05');
});
test('Maghrib after sunset follows the masjid\'s own sunset', () => {
  // Pune: sunset is about 6:04 PM on 24 December and about 7:15 PM at the end of June.
  assert.ok(Math.abs(maghribMin({ after: 5 }, '2026-12-24', m.lat, m.lng) - (18 * 60 + 9)) <= 3);
  assert.ok(Math.abs(maghribMin({ after: 5 }, '2027-06-30', m.lat, m.lng) - (19 * 60 + 20)) <= 3);
  assert.equal(maghribMin('18:10', '2026-12-24', m.lat, m.lng), 1090);
});
test('the next jamaat: today, Jumuah on Friday, and tomorrow\'s Fajr after Isha', () => {
  assert.deepEqual(nextJamaat(m, at('2026-12-24T13:15')), { k: 'dhuhr', min: 795, tomorrow: false });
  assert.equal(nextJamaat(m, at('2026-12-24T13:16')).k, 'asr');
  assert.deepEqual(nextJamaat(m, at('2026-12-25T13:20')), { k: 'jumuah', min: 810, tomorrow: false });
  assert.equal(nextJamaat(m, at('2026-12-25T13:40')).min, 855);
  assert.equal(nextJamaat({ ...m, times: { ...TIMES, jumuah: [] } }, at('2026-12-25T12:00')).k, 'dhuhr');
  assert.deepEqual(nextJamaat(m, at('2026-12-24T21:00')), { k: 'fajr', min: 375, tomorrow: true });
});
test('a planned change counts from its day, also for tomorrow\'s Fajr', () => {
  const p = { ...m, next: { from: '2027-01-01', times: { ...TIMES, fajr: '06:30' } } };
  assert.equal(dayTimes(p, '2026-12-31')[0].min, 375);
  assert.equal(dayTimes(p, '2027-01-01')[0].min, 390);
  assert.equal(nextJamaat(p, at('2026-12-31T22:00')).min, 390);
  assert.ok(planned(p, '2026-12-31')); assert.equal(planned(p, '2027-01-01'), null);
});
test('times nobody has confirmed for two weeks are stale', () => {
  assert.equal(isStale(m, at('2027-01-03T07:00')), false);
  assert.equal(isStale(m, at('2027-01-03T09:00')), true);
  assert.equal(isStale({ confirmedAt: undefined }), true);
});
test('only a rounded area is asked for, and a masjid is listed once', () => {
  assert.equal(networkArea(18.5204, 73.8567), networkArea(18.4712, 73.9333));
  const near = { lat: 18.5206, lng: 73.8569 }, far = { lat: 18.53, lng: 73.8567 };
  assert.deepEqual(withoutNetwork([near, far], [m], distanceKm), [far]);
});
test('a place from coordinates or a full map link', () => {
  const p = { lat: 18.52043, lng: 73.85674 };
  for (const s of ['18.52043, 73.85674', '18.52043 73.85674', 'https://www.google.com/maps/@18.52043,73.85674,17z', 'https://www.google.com/maps/place/X/@18.1,73.1,17z/data=!3m1!4b1!3d18.52043!4d73.85674',
    'https://maps.google.com/?q=18.52043,73.85674', 'https://www.google.com/maps/search/?api=1&query=18.52043%2C73.85674', 'https://www.openstreetmap.org/?mlat=18.52043&mlon=73.85674#map=19/1/1']) assert.deepEqual(parsePlace(s), p, s);
  for (const s of ['', 'Pune', 'https://maps.app.goo.gl/abc', '18.5', '95, 73']) assert.equal(parsePlace(s), null, s);
});
test('every word is there in the three languages, with the same blanks', () => {
  for (const [k, v] of Object.entries(TEXT)) {
    assert.equal(v.length, 3, k);
    const blanks = v.map((x) => [...x.matchAll(/\{\d\}/g)].map(String).sort().join());
    assert.ok(v.every((x) => x.trim()) && blanks.every((b) => b === blanks[0]), k);
  }
  setLang('hi');
  assert.equal(t('mins', 5), '5 मिनट');
  assert.match(say('check the time for Fajr: AM or PM may be wrong'), /फ़ज्र/);
  assert.match(say('enter the 6-digit PIN code'), /पिन/);
  setLang('en');
  assert.equal(say('something new'), 'Something new.');
  assert.equal(dateText('2027-01-01'), '1 January');
});
