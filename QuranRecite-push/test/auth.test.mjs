import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normEmail, passwordProblem, hashPassword, checkPassword, newCode, checkCode, codeEmail, sendEmail, CODE_MS } from '../src/auth.js';

test('email addresses are put in one form, and non-addresses refused', () => {
  assert.equal(normEmail('  Haroon@Example.COM '), 'haroon@example.com');
  assert.equal(normEmail('no-at-sign.com'), '');
  assert.equal(normEmail('a@b'), '');
  assert.equal(normEmail(''), '');
});

test('passwords need 8 characters with letters and a number', () => {
  assert.match(passwordProblem('abc1'), /8/);
  assert.match(passwordProblem('abcdefgh'), /number/);
  assert.equal(passwordProblem('quran2026'), '');
});

test('a password is kept as a salted hash and checked against it', async () => {
  const pw = await hashPassword('quran2026', 1000);
  assert.ok(!JSON.stringify(pw).includes('quran2026'));
  assert.equal(await checkPassword('quran2026', pw), true);
  assert.equal(await checkPassword('quran2027', pw), false);
  const again = await hashPassword('quran2026', 1000);
  assert.notEqual(again.hash, pw.hash, 'a new salt each time');
  assert.equal(await checkPassword('x', null), false);
});

test('a code works once for its purpose, until it expires', async () => {
  const now = 1_000_000;
  const { code, kept } = await newCode('u1', 'verify', now);
  assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify(kept).includes(code));
  assert.equal(await checkCode(kept, 'u1', 'verify', code, now), 'ok');
  assert.equal(await checkCode(kept, 'u1', 'verify', ` ${code.slice(0, 3)} ${code.slice(3)} `, now), 'ok', 'spaces are ignored');
  assert.equal(await checkCode(kept, 'u1', 'reset', code, now), 'none', 'not for another purpose');
  assert.equal(await checkCode(kept, 'u2', 'verify', code, now), 'wrong', 'not for another account');
  assert.equal(await checkCode(kept, 'u1', 'verify', code, now + CODE_MS + 1), 'expired');
  assert.equal(await checkCode({ ...kept, tries: 5 }, 'u1', 'verify', code, now), 'expired', 'five wrong tries end it');
});

test('the email holds the code, and is sent with Resend; without a key it says email is not set up', async () => {
  const m = codeEmail('123456', 'verify', 'Haroon <b>');
  assert.match(m.subject, /123456/);
  assert.match(m.html, /Haroon &lt;b&gt;/);
  await assert.rejects(sendEmail({}, 'a@b.co', m), /not set up/);
  let sent = null;
  await sendEmail({ RESEND_API_KEY: 'k', EMAIL_FROM: 'Quran Recite <no-reply@x.app>' }, 'a@b.co', m, async (url, o) => { sent = { url, ...o }; return { ok: true }; });
  assert.equal(sent.url, 'https://api.resend.com/emails');
  assert.equal(sent.headers.authorization, 'Bearer k');
  assert.deepEqual(JSON.parse(sent.body).to, ['a@b.co']);
  await assert.rejects(sendEmail({ RESEND_API_KEY: 'k', EMAIL_FROM: 'f' }, 'a@b.co', m, async () => ({ ok: false })), /could not be sent/);
});
