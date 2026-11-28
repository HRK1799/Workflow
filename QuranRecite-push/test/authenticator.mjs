// A simulated passkey authenticator for tests: a real P-256 key, real CBOR and real signatures.
import { b64u, fromB64u } from '../src/webpush.js';

const enc = new TextEncoder();
const ORIGIN = 'https://hrk1799.github.io', RP = 'hrk1799.github.io';
const sha = async (d) => new Uint8Array(await crypto.subtle.digest('SHA-256', d));

// Minimal CBOR writer for the test authenticator.
function cbor(v) {
  const head = (major, n) => (n < 24 ? [major << 5 | n] : n < 256 ? [major << 5 | 24, n] : [major << 5 | 25, n >> 8, n & 255]);
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') { const b = [...enc.encode(v)]; return [...head(3, b.length), ...b]; }
  if (v instanceof Uint8Array) return [...head(2, v.length), ...v];
  if (v instanceof Map) return [...head(5, v.size), ...[...v].flatMap(([k, x]) => [...cbor(k), ...cbor(x)])];
  throw new Error('cbor');
}
function rawToDer(raw) {
  const int = (b) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; let v = [...b.slice(i)]; if (v[0] & 0x80) v = [0, ...v]; return [2, v.length, ...v]; };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  return new Uint8Array([0x30, body.length, ...body]);
}

export async function authenticator(defaultOrigin = ORIGIN, defaultRp = RP) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const credId = crypto.getRandomValues(new Uint8Array(16));
  let count = 0;
  const authData = async (rp, withCred, flags = 0x05) => {
    const cnt = [0, 0, 0, ++count];
    const head = [...(await sha(enc.encode(rp))), withCred ? flags | 0x40 : flags, ...cnt];
    if (!withCred) return new Uint8Array(head);
    const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, fromB64u(jwk.x)], [-3, fromB64u(jwk.y)]]));
    return new Uint8Array([...head, ...new Uint8Array(16), 0, 16, ...credId, ...cose]);
  };
  return {
    credId,
    async create(challenge, origin = defaultOrigin, rp = defaultRp) {
      const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.create', challenge, origin }));
      const att = new Uint8Array(cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', await authData(rp, true)]])));
      return { id: b64u(credId), response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(att) } };
    },
    async get(challenge, origin = defaultOrigin, rp = defaultRp) {
      const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge, origin }));
      const ad = await authData(rp, false);
      const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new Uint8Array([...ad, ...(await sha(clientDataJSON))])));
      return { id: b64u(credId), response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(ad), signature: b64u(rawToDer(sig)) } };
    },
  };
}

