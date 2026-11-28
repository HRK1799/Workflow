// Passkeys (WebAuthn Level 2) checked on the server with Web Crypto only: a small CBOR reader for the attestation
// object, COSE public keys (ES256, RS256) to Web Crypto keys, and the registration and sign-in checks of the spec
// (type, challenge, origin, RP ID hash, user-present flag, signature, signature counter). Attestation: "none".
import { b64u, fromB64u } from './webpush.js';

const dec = new TextDecoder();

/** Reads one CBOR item (the subset WebAuthn uses): returns [value, next offset]. */
export function cborDecode(buf, at = 0) {
  const ib = buf[at];
  const major = ib >> 5;
  let info = ib & 31;
  let p = at + 1;
  let n = info;
  if (info === 24) { n = buf[p]; p += 1; }
  else if (info === 25) { n = (buf[p] << 8) | buf[p + 1]; p += 2; }
  else if (info === 26) { n = ((buf[p] << 24) >>> 0) + (buf[p + 1] << 16) + (buf[p + 2] << 8) + buf[p + 3]; p += 4; }
  else if (info === 27) { n = Number(new DataView(buf.buffer, buf.byteOffset + p, 8).getBigUint64(0)); p += 8; }
  else if (info > 27) throw new Error('unsupported CBOR');
  switch (major) {
    case 0: return [n, p];
    case 1: return [-1 - n, p];
    case 2: return [buf.slice(p, p + n), p + n];
    case 3: return [dec.decode(buf.slice(p, p + n)), p + n];
    case 4: { const a = []; for (let i = 0; i < n; i++) { const [v, q] = cborDecode(buf, p); a.push(v); p = q; } return [a, p]; }
    case 5: { const m = new Map(); for (let i = 0; i < n; i++) { const [k, q] = cborDecode(buf, p); const [v, r] = cborDecode(buf, q); m.set(k, v); p = r; } return [m, p]; }
    case 7: return [info === 20 ? false : info === 21 ? true : null, p];
    default: throw new Error('unsupported CBOR');
  }
}

/** authenticatorData: rpIdHash, flags, signCount and (when present) the attested credential. */
export function parseAuthData(ad) {
  const flags = ad[32];
  const out = { rpIdHash: ad.slice(0, 32), up: Boolean(flags & 1), uv: Boolean(flags & 4), signCount: new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0) };
  if (flags & 64) {
    const len = (ad[53] << 8) | ad[54];
    out.credentialId = ad.slice(55, 55 + len);
    const [cose] = cborDecode(ad, 55 + len);
    out.cose = cose;
  }
  return out;
}

/** A COSE key (ES256 or RS256) as a JWK, which is what is stored. */
export function coseToJwk(cose) {
  const kty = cose.get(1), alg = cose.get(3);
  if (kty === 2 && alg === -7) return { kty: 'EC', crv: 'P-256', x: b64u(cose.get(-2)), y: b64u(cose.get(-3)), alg: 'ES256' };
  if (kty === 3 && alg === -257) return { kty: 'RSA', n: b64u(cose.get(-1)), e: b64u(cose.get(-2)), alg: 'RS256' };
  throw new Error('unsupported passkey algorithm');
}

/** An ECDSA signature from DER (what authenticators send) to the raw r|s Web Crypto checks. */
export function derToRaw(der) {
  let p = 2;
  const read = () => { const len = der[p + 1]; let v = der.slice(p + 2, p + 2 + len); p += 2 + len; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const r = read(), s = read();
  const out = new Uint8Array(64); out.set(r); out.set(s, 32);
  return out;
}

const sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function checkClientData(clientDataJSON, type, challenge, origin) {
  const c = JSON.parse(dec.decode(clientDataJSON));
  if (c.type !== type) throw new Error('wrong ceremony type');
  if (c.challenge !== challenge) throw new Error('challenge does not match');
  if (c.origin !== origin) throw new Error('origin does not match');
  return c;
}

/** Registration: returns { credentialId (b64u), publicKey (JWK), signCount }. */
export async function verifyRegistration({ response }, { challenge, origin, rpId }) {
  const clientDataJSON = fromB64u(response.clientDataJSON);
  checkClientData(clientDataJSON, 'webauthn.create', challenge, origin);
  const [att] = cborDecode(fromB64u(response.attestationObject));
  const ad = parseAuthData(att.get('authData'));
  if (!same(ad.rpIdHash, await sha256(new TextEncoder().encode(rpId)))) throw new Error('RP ID does not match');
  if (!ad.up) throw new Error('user was not present');
  if (!ad.credentialId) throw new Error('no credential in the response');
  return { credentialId: b64u(ad.credentialId), publicKey: coseToJwk(ad.cose), signCount: ad.signCount };
}

/** Sign-in: checks the assertion with the stored key; returns the new signCount. */
export async function verifyAuthentication({ response }, { challenge, origin, rpId, publicKey, signCount }) {
  const clientDataJSON = fromB64u(response.clientDataJSON);
  checkClientData(clientDataJSON, 'webauthn.get', challenge, origin);
  const authData = fromB64u(response.authenticatorData);
  const ad = parseAuthData(authData);
  if (!same(ad.rpIdHash, await sha256(new TextEncoder().encode(rpId)))) throw new Error('RP ID does not match');
  if (!ad.up) throw new Error('user was not present');
  const signed = new Uint8Array([...authData, ...(await sha256(clientDataJSON))]);
  const sig = fromB64u(response.signature);
  let ok;
  if (publicKey.kty === 'EC') {
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: publicKey.x, y: publicKey.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig), signed);
  } else {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: publicKey.n, e: publicKey.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, signed);
  }
  if (!ok) throw new Error('signature does not verify');
  if (ad.signCount !== 0 || signCount !== 0) {
    if (ad.signCount <= signCount) throw new Error('signature counter went backwards (a cloned passkey?)');
  }
  return ad.signCount;
}
