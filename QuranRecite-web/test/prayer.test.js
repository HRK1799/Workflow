import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prayerHours, prayerDay, hhmm } from '../src/prayer.js';
import { qiblaBearing, distanceToKaaba } from '../src/qibla.js';

// Reference times recorded from AlAdhan (a widely used prayer-times service) for 5 cities, winter and the June
// solstice, 5 methods, both Asr schools. Ours must agree within one minute (both round to the minute), except Asr
// above 45 degrees latitude, where the low sun magnifies the small differences between sun-position models: there
// up to two minutes (London in January: the standard formula gives 14:01, AlAdhan 13:59).
const ref = JSON.parse(readFileSync(new URL('./fixtures/aladhan-reference.json', import.meta.url)));
const METHOD = { 1: 'Karachi', 2: 'ISNA', 3: 'MWL', 4: 'Makkah', 5: 'Egypt' };
const minutes = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

for (const c of ref.cases) {
  test(`prayer times: ${c.city} ${c.date} (${METHOD[c.method]}, Asr ${c.school ? 'Hanafi' : 'Shafi'})`, () => {
    const [day, month, year] = c.date.split('-').map(Number);
    const h = prayerHours({ year, month, day }, c.lat, c.lng, c.offset, METHOD[c.method], c.school ? 2 : 1);
    const ours = { Fajr: h.fajr, Sunrise: h.sunrise, Dhuhr: h.dhuhr, Asr: h.asr, Maghrib: h.maghrib, Isha: h.isha };
    for (const [k, v] of Object.entries(ours)) {
      const d = Math.abs(minutes(hhmm(v)) - minutes(c.times[k]));
      const allowed = k === 'Asr' && Math.abs(c.lat) > 45 ? 2 : 1;
      assert.ok(d <= allowed, `${k}: ours ${hhmm(v)}, reference ${c.times[k]}`);
    }
  });
}

test('each prayer ends when the next begins, and Isha ends at the next Fajr', () => {
  const d = prayerDay(new Date(2026, 0, 15), 24.8607, 67.0011, { method: 'Karachi', asrFactor: 2, offset: () => 5 });
  const p = d.prayers;
  assert.equal(p[1].end.getTime(), p[2].start.getTime());
  assert.equal(p[2].end.getTime(), p[3].start.getTime());
  assert.equal(p[3].end.getTime(), p[4].start.getTime());
  assert.equal(p[4].end.getDate(), 16);
  assert.ok(d.midnight > p[3].start && d.midnight < p[4].end);
});

test('Qibla bearings and distance', () => {
  const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b}`);
  near(qiblaBearing(51.5074, -0.1278), 118.99, 0.1); // London
  near(qiblaBearing(40.7128, -74.006), 58.48, 0.1); // New York
  near(distanceToKaaba(51.5074, -0.1278), 4793, 15);
});
