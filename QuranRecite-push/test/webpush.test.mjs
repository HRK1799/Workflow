// The push encryption and VAPID signature, checked the way a browser and a push service would: a simulated
// browser decrypts the message with its own keys, and the VAPID token's signature verifies with the public key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateVapidKeys, vapidAuthorization, encryptPayload, sendPush, b64u, fromB64u } from '../src/webpush.js';

const enc = new TextEncoder();
async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}
async function browser() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, pub, auth, subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u(pub), auth: b64u(auth) } } };
}
async function decrypt(b, body) {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPub = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, b.kp.privateKey, 256));
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...b.pub, ...asPub]);
  const ikm = await hkdf(b.auth, ecdh, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, cipher));
  assert.equal(plain.at(-1), 2, 'last-record delimiter');
  return new TextDecoder().decode(plain.slice(0, -1));
}

test('a browser decrypts the message with its own keys', async () => {
  const b = await browser();
  const body = await encryptPayload(b.subscription, JSON.stringify({ title: 'Time for Asr' }));
  assert.equal(new DataView(body.buffer, body.byteOffset).getUint32(16), 4096, 'record size');
  assert.equal(JSON.parse(await decrypt(b, body)).title, 'Time for Asr');
});

test('the VAPID token is signed for the push service and verifies with the public key', async () => {
  const vapid = await generateVapidKeys();
  const header = await vapidAuthorization('https://web.push.apple.com/abc', vapid, 'https://hrk1799.github.io/Workflow/', 1_800_000_000_000);
  const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, vapid.publicKey);
  const [h, p, s] = token.split('.');
  const claims = JSON.parse(new TextDecoder().decode(fromB64u(p)));
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.equal(claims.exp, 1_800_000_000 + 12 * 3600);
  const pub = await crypto.subtle.importKey('raw', fromB64u(vapid.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64u(s), enc.encode(`${h}.${p}`)));
});

test('sendPush posts the encrypted body with the right headers', async () => {
  const b = await browser();
  const vapid = await generateVapidKeys();
  let seen;
  const status = await sendPush(b.subscription, '{"title":"Drink some water"}', vapid, 'https://hrk1799.github.io/Workflow/', {
    fetchImpl: async (url, init) => { seen = { url, init }; return { status: 201 }; },
  });
  assert.equal(status, 201);
  assert.equal(seen.url, b.subscription.endpoint);
  assert.equal(seen.init.headers['Content-Encoding'], 'aes128gcm');
  assert.match(seen.init.headers.Authorization, /^vapid t=.+, k=/);
  assert.equal(JSON.parse(await decrypt(b, seen.init.body)).title, 'Drink some water');
});
