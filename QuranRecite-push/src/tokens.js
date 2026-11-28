// Signed tokens (HMAC-SHA-256) for passkey challenges (5 minutes) and sessions (30 days); the key is made on first
// use and kept by the server. Stateless: nothing to store per sign-in.
import { b64u, fromB64u } from './webpush.js';

const enc = new TextEncoder();
const key = (raw) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signToken(secret, payload) {
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body));
  return `${body}.${b64u(sig)}`;
}

/** The payload, or null when the token is forged, of another kind or expired. */
export async function readToken(secret, token, kind, now = Date.now()) {
  const [body, sig] = String(token ?? '').split('.');
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64u(sig), enc.encode(body)).catch(() => false);
  if (!ok) return null;
  const p = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  return p.kind === kind && p.exp > now ? p : null;
}

export const newSecret = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
