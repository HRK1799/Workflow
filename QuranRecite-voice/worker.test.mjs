// node --test QuranRecite-voice/worker.test.mjs — the worker with a stand-in for the voice service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const env = { ELEVENLABS_API_KEY: 'test-key', VOICE_ID: 'voice123', ALLOWED_ORIGINS: 'https://hrk1799.github.io' };
const req = (method, origin, body) => new Request('https://w.example/', { method, headers: origin ? { origin } : {}, body });

test('refuses other sites', async () => {
  assert.equal((await worker.fetch(req('POST', 'https://evil.example', 'x'), env)).status, 403);
});

test('answers the CORS preflight for the app', async () => {
  const r = await worker.fetch(req('OPTIONS', 'https://hrk1799.github.io'), env);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://hrk1799.github.io');
});

test('refuses a take over 60 seconds', async () => {
  const r = await worker.fetch(req('POST', 'https://hrk1799.github.io', new Uint8Array(2_200_000)), env);
  assert.equal(r.status, 413);
});

test('sends the take with the key and returns the audio', async () => {
  const real = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url, key: init.headers['xi-api-key'], audio: init.body.get('audio'), model: init.body.get('model_id') };
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } });
  };
  try {
    const r = await worker.fetch(req('POST', 'https://hrk1799.github.io', new Uint8Array(1000)), env);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'audio/mpeg');
    assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3]);
    assert.match(seen.url, /speech-to-speech\/voice123/);
    assert.equal(seen.key, 'test-key');
    assert.equal(seen.audio.size, 1000);
    assert.equal(seen.model, 'eleven_multilingual_sts_v2');
  } finally {
    globalThis.fetch = real;
  }
});
