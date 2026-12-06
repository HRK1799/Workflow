// Passkeys end to end against a simulated authenticator (a real P-256 key, real CBOR, real signatures), as an
// iPhone or Android phone would answer, plus the attacks the checks must stop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyRegistration, verifyAuthentication } from '../src/webauthn.js';
import { signToken, readToken, newSecret } from '../src/tokens.js';
import { b64u, fromB64u } from '../src/webpush.js';
import { authenticator } from './authenticator.mjs';

const enc = new TextEncoder();
const ORIGIN = 'https://hrk1799.github.io', RP = 'hrk1799.github.io';
const sha = async (d) => new Uint8Array(await crypto.subtle.digest('SHA-256', d));

test('register, then sign in with the passkey', async () => {
  const a = await authenticator();
  const reg = await verifyRegistration(await a.create('chal-1'), { challenge: 'chal-1', origin: ORIGIN, rpId: RP });
  assert.equal(reg.credentialId, b64u(a.credId));
  assert.equal(reg.publicKey.kty, 'EC');
  const count = await verifyAuthentication(await a.get('chal-2'), { challenge: 'chal-2', origin: ORIGIN, rpId: RP, publicKey: reg.publicKey, signCount: reg.signCount });
  assert.equal(count, 2);
});

test('the checks stop a wrong challenge, origin, site, key or a replayed counter', async () => {
  const a = await authenticator();
  const reg = await verifyRegistration(await a.create('c'), { challenge: 'c', origin: ORIGIN, rpId: RP });
  const ctx = { challenge: 'x', origin: ORIGIN, rpId: RP, publicKey: reg.publicKey, signCount: reg.signCount };
  await assert.rejects(verifyAuthentication(await a.get('other'), ctx), /challenge/);
  await assert.rejects(verifyAuthentication(await a.get('x', 'https://evil.example'), ctx), /origin/);
  await assert.rejects(verifyAuthentication(await a.get('x', ORIGIN, 'evil.example'), ctx), /RP ID/);
  const b = await authenticator();
  await assert.rejects(verifyAuthentication(await b.get('x'), ctx), /signature/);
  await assert.rejects(verifyAuthentication(await a.get('x'), { ...ctx, signCount: 99 }), /counter/);
  await assert.rejects(verifyRegistration(await a.create('c', ORIGIN, 'evil.example'), { challenge: 'c', origin: ORIGIN, rpId: RP }), /RP ID/);
});

test('signed tokens: kind, expiry and forgery', async () => {
  const s = fromB64u(newSecret());
  const t = await signToken(s, { kind: 'session', uid: 'u1', exp: 2000 });
  assert.equal((await readToken(s, t, 'session', 1000)).uid, 'u1');
  assert.equal(await readToken(s, t, 'session', 3000), null, 'expired');
  assert.equal(await readToken(s, t, 'challenge', 1000), null, 'other kind');
  assert.equal(await readToken(fromB64u(newSecret()), t, 'session', 1000), null, 'other key');
  // Change the signature's first letter: all six of its bits count. (The last letter of a 32-byte signature carries
  // two unused bits, so changing it to 'A' left the signature the same about one time in sixteen.)
  const at = t.indexOf('.') + 1;
  const tampered = t.slice(0, at) + (t[at] === 'A' ? 'B' : 'A') + t.slice(at + 1);
  assert.equal(await readToken(s, tampered, 'session', 1000), null, 'tampered');
});
