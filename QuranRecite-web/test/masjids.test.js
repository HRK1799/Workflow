import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roundedArea, overpassQuery, parseMasjids, nearest, masjidsAround, mappedNear, validateMasjid, noteText, createNote, noteStatus, OVERPASS_SERVERS } from '../src/masjids.js';

const sample = JSON.parse(readFileSync(new URL('./fixtures/overpass-sample.json', import.meta.url)));
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
const HOME = [24.8607, 67.0011];

test('only a rounded area is sent, never the position', () => {
  const a = roundedArea(...HOME);
  assert.equal(a.key, '24.9,67');
  assert.ok(a.s <= 24.8607 && a.n >= 24.8607 && a.w <= 67.0011 && a.e >= 67.0011, 'the area holds the learner');
  const q = overpassQuery(a);
  assert.ok(!q.includes('24.8607') && !q.includes('67.0011'), q);
  assert.ok(roundedArea(24.86, 67.04).key === roundedArea(24.88, 66.98).key, 'nearby positions share one area');
});

test('parse and sort by distance, with direction', () => {
  const list = parseMasjids(sample);
  assert.equal(list.length, 4, 'the element with no position is dropped');
  const near = nearest(list, ...HOME);
  assert.equal(near[0].name, 'Test Masjid A');
  assert.equal(near[0].nameAr, 'مسجد أ');
  assert.equal(near[0].address, 'Test Road, Karachi');
  assert.equal(near[1].dir, 'N');
  assert.equal(near.find((m) => m.name === 'Test Musalla C').kind, 'Musalla');
  assert.equal(near.at(-1).name, null, 'unnamed stays, last');
  assert.equal(near[0].osm, 'https://www.openstreetmap.org/node/101');
});

test('masjidsAround asks all servers at once, takes the first good answer, cancels the rest, caches', async () => {
  const calls = [];
  const aborted = [];
  const fetchImpl = (url, init) => {
    calls.push({ url, body: init.body });
    init.signal.addEventListener('abort', () => aborted.push(url));
    if (url === OVERPASS_SERVERS[0]) return Promise.reject(new Error('reset'));
    if (url === OVERPASS_SERVERS[1]) return Promise.resolve(json({ remark: 'busy' }, 504));
    if (url === OVERPASS_SERVERS[2]) return new Promise((r) => setTimeout(() => r(json(sample)), 20));
    return new Promise(() => {}); // never answers
  };
  const storage = memory();
  const r = await masjidsAround(...HOME, { fetchImpl, storage, now: 1000 });
  assert.equal(r.list.length, 4);
  assert.deepEqual(calls.map((c) => c.url).sort(), [...OVERPASS_SERVERS].sort());
  assert.ok(calls.every((c) => !decodeURIComponent(c.body).includes('24.8607')));
  assert.ok(aborted.includes(OVERPASS_SERVERS[3]), 'the server that never answered is cancelled');
  const again = await masjidsAround(...HOME, { fetchImpl, storage, now: 2000 });
  assert.equal(again.fromCache, true);
  assert.equal(calls.length, 4, 'no request for a cached area');
});

test('when no server answers in time, a plain message', async () => {
  await assert.rejects(
    masjidsAround(10, 10, { fetchImpl: (u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))), storage: memory(), timeoutMs: 30 }),
    /did not answer in time/,
  );
});

test('duplicate check finds a masjid already mapped within 150 m', () => {
  const list = parseMasjids(sample);
  assert.equal(mappedNear(list, 24.8615, 67.0052).length, 1);
  assert.equal(mappedNear(list, 24.95, 67.2).length, 0);
});

test('the form is checked before anything is sent', () => {
  const ok = { name: 'Masjid Al-Noor', kind: 'Masjid', jumuah: 'yes', details: 'Next to the park', lat: 24.86, lng: 67.0, confirmed: true };
  assert.deepEqual(validateMasjid(ok), []);
  assert.equal(validateMasjid({ ...ok, name: ' ' }).length, 1);
  assert.equal(validateMasjid({ ...ok, lat: NaN }).length, 1);
  assert.equal(validateMasjid({ ...ok, details: 'Call 0300 1234567' }).length, 1);
  assert.equal(validateMasjid({ ...ok, confirmed: false }).length, 1);
  const t = noteText(ok);
  assert.match(t, /Name: Masjid Al-Noor/);
  assert.match(t, /amenity=place_of_worship, religion=muslim, name=Masjid Al-Noor/);
});

test('createNote posts lat, lon and text; noteStatus reads it back', async () => {
  let sent;
  const fetchImpl = async (url, init) => {
    if (init?.method === 'POST') { sent = { url, body: Object.fromEntries(init.body) }; return json({ properties: { id: 4242, status: 'open' } }); }
    assert.match(url, /notes\/4242\.json$/);
    return json({ properties: { status: 'closed' } });
  };
  const f = { name: 'Masjid Al-Noor', kind: 'Masjid', jumuah: 'no', lat: 24.86, lng: 67.0, confirmed: true };
  const note = await createNote(f, { fetchImpl });
  assert.deepEqual(note, { id: 4242, url: 'https://www.openstreetmap.org/note/4242' });
  assert.equal(sent.url, 'https://api.openstreetmap.org/api/0.6/notes.json');
  assert.equal(sent.body.lat, '24.86');
  assert.equal(sent.body.lon, '67');
  assert.equal(await noteStatus(4242, { fetchImpl }), 'closed');
});
