import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderSummaries, loadSettings } from '../src/reminders.js';

const mem = (v) => ({ getItem: () => (v ? JSON.stringify(v) : null), setItem() {} });

test('each reminder reads as one short line', () => {
  const off = reminderSummaries(loadSettings(mem(null)));
  assert.deepEqual([off.salat.text, off.water.text, off.adhkar.text], ['Off', 'Off', 'Off']);
  const s = loadSettings(mem({
    salat: { on: true, level: 'medium', followUp: true, prayers: { Fajr: true, Dhuhr: false, Asr: true, Maghrib: true, Isha: true } },
    water: { on: true, level: 'easy', everyMin: 90, from: '08:00', to: '22:00', goalMl: 2500 },
    adhkar: { on: true, morning: 'prayer', evening: 'time', eveningTime: '17:30' },
  }));
  const r = reminderSummaries(s);
  assert.equal(r.salat.text, 'Medium · 4 prayers · before each ends');
  assert.equal(r.water.text, 'Easy · every 1.5 h · 2.5 L a day');
  assert.equal(r.adhkar.text, 'Morning after Fajr · Evening at 17:30');
  s.adhkar.morning = 'off'; s.adhkar.evening = 'off';
  assert.deepEqual(reminderSummaries(s).adhkar, { on: false, text: 'Off' });
  s.salat.prayers = { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true }; s.salat.followUp = false;
  assert.equal(reminderSummaries(s).salat.text, 'Medium · all 5 prayers');
});
