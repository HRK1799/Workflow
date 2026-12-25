import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DirectoryStore, FollowerStore, cleanTimes, cleanFrom, cleanRegistration, cleanArea, cleanFollower, publicMasjid, timesNotice, istDate } from '../src/masjid.js';

const sql = () => { const db = new DatabaseSync(':memory:'); return { exec: (q, ...a) => db.prepare(q).all(...a) }; };
const TIMES = { fajr: '06:15', dhuhr: '13:15', asr: '16:45', maghrib: { after: 5 }, isha: '20:00', jumuah: ['13:30'] };
const FORM = { name: 'Masjid Noor', lat: 18.5204, lng: 73.8567, city: 'Pune', pin: '411001', managed: 'trust', facilities: ['wudu', 'women', 'pool'], agree: true,
  people: [{ name: 'Ahmed', post: 'President', phone: '+91 98765 43210' }, { name: 'Salim', post: 'Secretary', phone: '+91 98765 43211' }], times: TIMES };
const NOW = Date.parse('2026-12-24T06:30:00Z'); // 12:00 in India
const ALL = { called: true, board: true, people: true };
const add = (d, over = {}, uid = 'u1') => d.register(uid, cleanRegistration({ ...FORM, ...over }), 'Ahmed', NOW);

test('times: every prayer, in its part of the day and in order', () => {
  assert.deepEqual(cleanTimes(TIMES), TIMES);
  assert.throws(() => cleanTimes({ ...TIMES, fajr: '' }), /Fajr/);
  assert.throws(() => cleanTimes({ ...TIMES, fajr: '18:15' }), /AM or PM/);
  assert.throws(() => cleanTimes({ ...TIMES, asr: '25:00' }), /Asr/);
  assert.throws(() => cleanTimes({ ...TIMES, dhuhr: '15:20', asr: '15:00' }), /after Dhuhr/);
  assert.throws(() => cleanTimes({ ...TIMES, maghrib: { after: 90 } }), /sunset/);
  assert.throws(() => cleanTimes({ ...TIMES, maghrib: '20:10' }), /order/);
  assert.deepEqual(cleanTimes({ ...TIMES, jumuah: ['14:15', '', '13:30', '13:30'] }).jumuah, ['13:30', '14:15']);
  assert.deepEqual(cleanTimes({ ...TIMES, jumuah: [] }).jumuah, []);
});

test('a planned change starts after today, by India\'s date', () => {
  const late = Date.parse('2026-12-24T19:00:00Z'); // already the 25th in India
  assert.equal(istDate(late), '2026-12-25');
  assert.throws(() => cleanFrom('2026-12-25', late), /after today/);
  assert.equal(cleanFrom('2026-12-26', late), '2026-12-26');
  assert.throws(() => cleanFrom('2027-02-31', NOW), /date/);
  assert.throws(() => cleanFrom('2027-12-01', NOW), /4 months/);
});

test('a registration needs a place in India, a PIN code, two people and the committee\'s agreement', () => {
  assert.deepEqual(cleanRegistration(FORM).facilities, ['women', 'wudu']);
  for (const [bad, why] of [[{ lat: '' }, /place/], [{ lat: null }, /place/], [{ lat: 51.5, lng: 0 }, /India/], [{ pin: '4110' }, /PIN/], [{ people: FORM.people.slice(0, 1) }, /two/],
    [{ people: [FORM.people[0], { name: 'B', phone: '9876543210' }] }, /different/], [{ agree: false }, /agreed/], [{ name: ' ' }, /name/]]) assert.throws(() => cleanRegistration({ ...FORM, ...bad }), why);
});

test('only a verified masjid is found, and nothing private is shown', () => {
  const d = new DirectoryStore(sql());
  const m = add(d);
  const area = cleanArea('18.4,73.7,18.6,73.9');
  assert.deepEqual(d.near(area), []);
  assert.deepEqual(d.search('noor'), []);
  assert.throws(() => d.decide(m.id, 'verified', { checks: { called: true, board: true } }, 'admin', NOW), /three checks/);
  d.decide(m.id, 'verified', { checks: ALL, notes: 'spoke to Ahmed' }, 'admin', NOW);
  assert.equal(d.near(area).length, 1);
  assert.equal(d.search('411001').length, 1);
  assert.equal(d.search('%').length, 0);
  const { id: _, ...shown } = publicMasjid(d.masjid(m.id)); // without its random id, which may contain "u1"
  const seen = JSON.stringify(shown);
  for (const secret of ['98765', 'Ahmed', 'u1', 'spoke', 'Salim']) assert.ok(!seen.includes(secret), secret);
  assert.throws(() => d.decide(m.id, 'suspended', {}, 'admin', NOW), /reason/);
  d.decide(m.id, 'suspended', { reason: 'new committee' }, 'admin', NOW);
  assert.deepEqual(d.near(area), []);
  assert.equal(d.mine('u1')[0].reason, 'new committee');
  assert.throws(() => cleanArea('0,0,40,40'), /large/);
});

test('one masjid a place, three waiting per person, and a declined one can apply again', () => {
  const d = new DirectoryStore(sql());
  const a = add(d);
  assert.throws(() => add(d, { lat: 18.5205 }, 'u2'), /already registered/);
  d.decide(a.id, 'rejected', { reason: 'no answer' }, 'admin', NOW);
  add(d); add(d, { lat: 18.6 }); add(d, { lat: 18.7 });
  assert.throws(() => add(d, { lat: 18.8 }), /3 masjids/);
});

test('proof files: only the applicant\'s own, once', () => {
  const d = new DirectoryStore(sql());
  d.addFile({ key: 'k1', uid: 'u1', name: 'board.jpg', type: 'image/jpeg', kind: 'image', at: NOW });
  assert.throws(() => add(d, { proof: ['k1'] }, 'u2'), /attached/);
  const m = add(d, { proof: ['k1'] });
  assert.equal(d.files(m.id).length, 1);
  assert.throws(() => add(d, { lat: 18.9, proof: ['k1'] }), /attached/);
});

test('the team: an invite works once and expires; a masjid keeps a lead', () => {
  const d = new DirectoryStore(sql());
  const { id } = add(d);
  d.invite(id, { hash: 'h1', role: 'helper', name: 'Muezzin', by: 'u1' }, NOW);
  assert.throws(() => d.invite(id, { hash: 'h9', role: 'admin', name: 'x', by: 'u1' }, NOW), /choose/);
  assert.throws(() => d.join('h1', 'u2', 'Bilal', NOW + 8 * 86400000), /expired/);
  assert.deepEqual(d.join('h1', 'u2', 'Bilal', NOW), { id, role: 'helper' });
  assert.throws(() => d.join('h1', 'u3', 'X', NOW), /used/);
  assert.equal(d.role(id, 'u2'), 'helper');
  assert.equal(d.role(id, 'u3'), null);
  assert.throws(() => d.leave(id, 'u1', 'u1', NOW), /at least one lead/);
  d.invite(id, { hash: 'h2', role: 'lead', name: '', by: 'u1' }, NOW);
  d.join('h2', 'u2', 'Bilal', NOW); // a helper made a lead
  d.leave(id, 'u1', 'u2', NOW);
  assert.equal(d.role(id, 'u1'), null);
});

test('times: a planned change waits for its day, then becomes the current times', () => {
  const d = new DirectoryStore(sql());
  const { id } = add(d);
  const later = { ...TIMES, asr: '17:00' };
  const r = d.setTimes(id, later, '2027-01-01', 'u1', 'lead', NOW);
  assert.equal(r.masjid.times.asr, '16:45');
  assert.equal(r.masjid.next.times.asr, '17:00');
  assert.equal(d.confirm(id, 'u1', 'helper', NOW + 86400000).times.asr, '16:45');
  const after = d.confirm(id, 'u1', 'helper', Date.parse('2027-01-01T03:00:00Z'));
  assert.equal(after.times.asr, '17:00');
  assert.equal(after.next, null);
  // Cancelling after the day has come does not bring back the old times.
  d.setTimes(id, TIMES, '2027-01-05', 'u1', 'lead', Date.parse('2027-01-02T03:00:00Z'));
  assert.equal(d.dropNext(id, 'u1', Date.parse('2027-01-06T03:00:00Z')).times.asr, '16:45');
});

test('the notice names only what changed, in each language', () => {
  const now = { ...TIMES, asr: '17:00', jumuah: [] };
  assert.deepEqual(timesNotice('Masjid Noor', TIMES, now), { title: 'Masjid Noor: jamaat times changed', body: 'Asr 5:00 PM, no Jumuah' });
  assert.match(timesNotice('N', TIMES, now, { from: '2027-01-01' }).body, /^From 1 January: Asr/);
  assert.match(timesNotice('N', TIMES, now, { lang: 'ur' }).body, /عصر 5:00/);
  assert.equal(timesNotice('N', TIMES, { ...TIMES }), null);
});

test('deleting an account: out of the teams, waiting applications go, a verified masjid stays without them', () => {
  const d = new DirectoryStore(sql());
  const a = add(d), b = add(d, { lat: 18.9 });
  d.decide(a.id, 'verified', { checks: ALL }, 'admin', NOW);
  d.addFile({ key: 'loose', uid: 'u1', name: 'x', type: 'image/png', kind: 'image', at: NOW });
  assert.deepEqual(d.removeUser('u1'), ['loose']);
  assert.equal(d.masjid(b.id), null);
  assert.equal(d.masjid(a.id).status, 'verified');
  const dump = d.dump();
  for (const t of ['member', 'log', 'file', 'report']) assert.ok(!dump[t].some((row) => Object.values(row).includes('u1')), t); // whole values: a random id may contain "u1"
  assert.equal(d.masjid(a.id).applicant, '');
});

test('a backup puts back what is missing and changes nothing else', () => {
  const d = new DirectoryStore(sql());
  const { id } = add(d);
  const dump = d.dump();
  d.setTimes(id, { ...TIMES, asr: '17:00' }, '', 'u1', 'lead', NOW);
  assert.equal(d.restore(dump), 0);
  assert.equal(d.masjid(id).times.asr, '17:00');
  const e = new DirectoryStore(sql());
  assert.equal(e.restore(dump), 1);
  assert.equal(e.role(id, 'u1'), 'lead');
});

const sub = (n, lang) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${String(n).padStart(3, '0')}`, p256dh: 'k', auth: 'a', lang });
test('followers: only real push services', () => {
  const keys = { p256dh: 'k', auth: 'a' };
  assert.equal(cleanFollower({ subscription: { endpoint: 'https://web.push.apple.com/x', keys }, lang: 'hi' }).lang, 'hi');
  for (const endpoint of ['https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://notfcm.googleapis.com.x/', 'https://fcm.googleapis.com:8443/x', 'x']) {
    assert.throws(() => cleanFollower({ subscription: { endpoint, keys } }), /subscription/, endpoint);
  }
});

test('a notice reaches every follower once, in batches, in their language; gone phones are dropped', async () => {
  const f = new FollowerStore(sql());
  for (let i = 0; i < 60; i += 1) f.follow(sub(i, i % 2 ? 'ur' : 'en'), NOW);
  f.follow(sub(3, 'hi'), NOW); // again, in another language: still one
  f.queue({ id: 'm1', tag: 't', words: { en: { title: 'E' }, ur: { title: 'U' }, hi: { title: 'H' } } }, NOW);
  const got = [];
  const send = async (x, p) => { got.push([x.endpoint, JSON.parse(p).title]); if (x.endpoint.endsWith('005')) return 410; if (x.endpoint.endsWith('006')) throw new Error('down'); return 201; };
  let runs = 1;
  while (await f.step(send, NOW)) runs += 1;
  assert.equal(runs, 3);
  assert.equal(new Set(got.map(([e]) => e)).size, 60);
  assert.equal(got.length, 60);
  assert.equal(got.find(([e]) => e.endsWith('003'))[1], 'H');
  assert.equal(f.count(), 59);
  f.queue({ id: 'm1', words: { en: {} } }, NOW - 7 * 3600000); // too old to be useful
  assert.equal(await f.step(send, NOW), false);
  assert.equal(got.length, 60);
});
