import { test } from 'node:test';
import assert from 'node:assert/strict';

// worker.js imports 'cloudflare:workers'; test its pure part through a copy-free import trick: cleanSchedule only.
const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8'));
const cleanSchedule = new Function(`${src.slice(src.indexOf('const MAX_ITEMS'), src.indexOf('const MAX_PHOTO')).replace('export function', 'function')}; return cleanSchedule;`)();

const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'x', auth: 'y' } };
const NOW = 1_800_000_000_000;

test('the schedule is checked and trimmed', () => {
  const r = cleanSchedule({ subscription: sub, reminders: [
    { at: NOW + 3600000, title: 'Time for Asr', kind: 'salat', level: 'medium', prayer: 'Asr' },
    { at: NOW - 3600000, title: 'old' },
    { at: NOW + 30 * 24 * 3600000, title: 'too far' },
    { at: NOW + 60000, title: 'x'.repeat(200), kind: 'water', level: 'weird' },
  ] }, NOW);
  assert.deepEqual(r.items.map((i) => i.at), [NOW + 60000, NOW + 3600000]);
  assert.equal(r.items[0].title.length, 80);
  assert.equal(r.items[0].level, 'easy');
  assert.equal(r.items[1].prayer, 'Asr');
  assert.throws(() => cleanSchedule({ subscription: { endpoint: 'http://x' }, reminders: [] }, NOW), /subscription/);
});

test('adhkar alarms keep their kind and set; anything else falls back', () => {
  const r = cleanSchedule({ subscription: sub, reminders: [
    { at: NOW + 60000, title: 'Morning adhkar', kind: 'adhkar', set: 'morning' },
    { at: NOW + 120000, title: 'Evening adhkar', kind: 'adhkar', set: 'night' },
    { at: NOW + 180000, title: 'x', kind: 'other', set: 'evening' },
  ] }, NOW);
  assert.deepEqual(r.items.map((i) => [i.kind, i.set]), [['adhkar', 'morning'], ['adhkar', undefined], ['salat', 'evening']]);
});
