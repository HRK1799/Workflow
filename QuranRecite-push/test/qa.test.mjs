import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DeskStore, cleanQuestion, cleanMufti, publicMufti, isAdmin, fileKind, tempPassword } from '../src/qa.js';

// The Durable Object's sql.exec(), on Node's SQLite.
const sql = () => { const db = new DatabaseSync(':memory:'); return { exec: (q, ...a) => db.prepare(q).all(...a) }; };
const upload = (d, key, uid, kind = 'image', type = 'image/png') => d.addUpload({ key, uid, name: `${key}.png`, type, kind, size: 10, at: 1 });
const hanafi = { madhhab: 'hanafi', languages: ['en', 'ur'] };

test('a question: text or a voice note, a title, and a school and language from the lists', () => {
  assert.throws(() => cleanQuestion({}), /write your question/);
  assert.deepEqual(cleanQuestion({ text: 'Is it allowed to…\nmore', madhhab: 'hanafi', lang: 'ur', share: 1 }),
    { title: 'Is it allowed to…', text: 'Is it allowed to…\nmore', madhhab: 'hanafi', lang: 'ur', share: true });
  assert.equal(cleanQuestion({ audio: 'k', madhhab: 'nope', lang: 'xx' }).title, 'Voice question');
  assert.equal(cleanQuestion({ audio: 'k', madhhab: 'nope' }).madhhab, 'any');
  assert.equal(cleanQuestion({ text: 'x'.repeat(9000) }).text.length, 5000);
});

test('a mufti: a name, a language, the checks done; what the public sees leaves out the notes', () => {
  assert.throws(() => cleanMufti({ languages: ['en'] }), /name/);
  assert.throws(() => cleanMufti({ name: 'M' }), /language/);
  const m = cleanMufti({ name: ' Mufti Ahmad ', madhhab: 'hanafi', languages: ['ur', 'ur', 'zz', 'en'], verification: { identity: true, certificate: 1, notes: 'saw the sanad' } });
  assert.deepEqual(m.languages, ['ur', 'en']);
  assert.deepEqual(m.verification, { identity: true, certificate: true, reference: false, notes: 'saw the sanad' });
  const p = publicMufti({ ...m, uid: 'u1', active: true });
  assert.deepEqual(p.verified, ['identity', 'certificate']);
  assert.equal(p.verification, undefined);
});

test('admins: verified accounts whose email is listed', () => {
  const env = { ADMIN_EMAILS: ' Admin@Example.com , other@x.org' };
  assert.equal(isAdmin(env, { email: 'admin@example.com', emailVerified: true }), true);
  assert.equal(isAdmin(env, { email: 'admin@example.com', emailVerified: false }), false);
  assert.equal(isAdmin({}, { email: 'admin@example.com', emailVerified: true }), false);
  assert.equal(isAdmin({ ADMIN_IDS: 'abc, def' }, {}, 'def'), true);
  assert.equal(isAdmin({ ADMIN_IDS: 'abc' }, {}, 'ab'), false);
  assert.equal(isAdmin({ ADMIN_IDS: '' }, {}, ''), false);
});

test('files: photos, PDFs and voice notes only; a first password to give', () => {
  assert.equal(fileKind('audio/webm;codecs=opus'), 'audio');
  assert.equal(fileKind('image/jpeg'), 'image');
  assert.equal(fileKind('application/pdf'), 'pdf');
  assert.equal(fileKind('text/html'), '');
  assert.match(tempPassword(), /^[a-z]+-[a-z]+-\d{4}$/);
});

test('asking, taking (only once), answering, following up', () => {
  const d = new DeskStore(sql());
  upload(d, 'a1', 'asker'); upload(d, 'v1', 'asker', 'audio', 'audio/webm'); upload(d, 'x1', 'stranger');
  assert.throws(() => d.create('asker', cleanQuestion({ text: 'Q' }), { text: 'Q', files: ['x1'] }, 100), /could not be attached/);
  const q = d.create('asker', cleanQuestion({ text: 'My question', madhhab: 'hanafi', lang: 'ur' }), { text: 'My question', audio: 'v1', files: ['a1'] }, 100);
  assert.equal(q.status, 'open');
  assert.throws(() => d.create('asker', cleanQuestion({ text: 'Again' }), { text: 'Again', files: ['a1'] }, 101), /could not be attached/); // a file is used once
  assert.equal(d.messages(q.id)[0].audio.key, 'v1');
  assert.equal(d.messages(q.id)[0].files[0].name, 'a1.png');
  assert.equal(d.uploadOf('a1').qid, q.id);
  // Muftis: matching school and language see it; another school or language does not.
  assert.equal(d.open(hanafi).length, 1);
  assert.equal(d.open({ madhhab: 'shafii', languages: ['ur'] }).length, 0);
  assert.equal(d.open({ madhhab: 'any', languages: ['ur'] }).length, 1);
  assert.equal(d.open({ madhhab: 'hanafi', languages: ['ar'] }).length, 0);
  d.take(q.id, 'm1');
  assert.throws(() => d.take(q.id, 'm2'), /another mufti/);
  assert.equal(d.open(hanafi).length, 0);
  assert.equal(d.assigned('m1').length, 1);
  const a = d.reply(q.id, 'mufti', 'm1', { text: 'The answer', audio: null, files: [] }, 200);
  assert.equal(a.status, 'answered'); assert.equal(a.unread, true); assert.equal(a.answered, 200);
  d.seen(q.id, 'asker');
  assert.equal(d.question(q.id).unread, false);
  const f = d.reply(q.id, 'asker', 'asker', { text: 'A follow-up', audio: null, files: [] }, 300);
  assert.equal(f.status, 'taken'); assert.equal(f.muftiUnread, true);
  assert.deepEqual(d.messages(q.id).map((m) => m.role), ['asker', 'mufti', 'asker']);
  assert.equal(d.reply(q.id, 'mufti', 'm1', { text: 'More', audio: null, files: [] }, 400).answered, 200); // the first answer's time stays
});

test('handing back, the admin assigning, sharing, closing, deleting', () => {
  const d = new DeskStore(sql());
  const q = d.create('u', cleanQuestion({ text: 'Q', share: true }), { text: 'Q', files: [] }, 1);
  d.take(q.id, 'm1');
  assert.throws(() => d.release(q.id, 'm2'), /handed back/);
  assert.equal(d.release(q.id, 'm1').status, 'open');
  assert.equal(d.take(q.id, 'm2', { force: true }).mufti, 'm2');
  assert.equal(d.shared().length, 0); // shared only once answered
  d.reply(q.id, 'mufti', 'm2', { text: 'A', audio: null, files: [] }, 5);
  assert.equal(d.shared().length, 1);
  assert.equal(d.setShare(q.id, false).share, false);
  assert.equal(d.shared().length, 0);
  assert.equal(d.close(q.id).status, 'closed');
  assert.throws(() => d.reply(q.id, 'asker', 'u', { text: 'x', audio: null, files: [] }, 6), /closed/);
  upload(d, 'z', 'u');
  const q2 = d.create('u', cleanQuestion({ text: 'Q2' }), { text: 'Q2', files: ['z'] }, 7);
  assert.equal(d.countSince('u', 0), 2);
  assert.deepEqual(d.removeUser('u'), ['z']);
  assert.equal(d.question(q2.id), null);
  assert.equal(d.messages(q2.id).length, 0);
});

test('muftis: saved, edited, made inactive; the date first added stays', () => {
  const d = new DeskStore(sql());
  d.saveMufti('m1', { ...cleanMufti({ name: 'A', madhhab: 'hanafi', languages: ['ur'] }) }, true, 10);
  d.saveMufti('m2', { ...cleanMufti({ name: 'B', languages: ['en'] }) }, true, 20);
  assert.equal(d.muftis({ activeOnly: true }).length, 2);
  const m = d.saveMufti('m1', { ...d.mufti('m1'), title: 'Mufti' }, false, 30);
  assert.equal(m.active, false); assert.equal(m.created, 10); assert.equal(m.title, 'Mufti');
  assert.deepEqual(d.muftis({ activeOnly: true }).map((x) => x.uid), ['m2']);
});
