// Optional accounts with passkeys (Face ID / Touch ID; no password), through the app's server (QuranRecite-push).
// The session is kept on this phone; signing out forgets it. Recordings never leave the phone.
import { PUSH_URL } from './push.js';
import { readSnapshot, writeSnapshot, mergeSnapshots } from './sync.js';

const SESSION = 'session';
const PROFILE = 'profile';
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const get = (k) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } };

export const accountsAvailable = () => Boolean(PUSH_URL) && 'credentials' in navigator && typeof PublicKeyCredential !== 'undefined';
export const signedIn = () => Boolean(get(SESSION));
export const cachedProfile = () => get(PROFILE);
/** The account's id (for linking a Premium purchase to it) and its Premium status, as the server last said. */
export const accountId = () => (signedIn() ? get('accountId') : null);
export const cachedPremium = () => (signedIn() ? get('premium') : null);
const keep = (r) => { set(PROFILE, r.profile); if (r.id) set('accountId', r.id); if (r.premium) set('premium', r.premium); };

async function api(path, { method = 'GET', body } = {}) {
  const session = get(SESSION);
  const res = await fetch(`${PUSH_URL}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(session ? { authorization: `Bearer ${session}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session) signOut();
  if (!res.ok) throw new Error(data.error || `the server answered ${res.status}`);
  return data;
}

const friendly = (e) => (e?.name === 'NotAllowedError' ? new Error('The passkey request was cancelled or timed out.') : e);

/** Creates an account and its passkey (call from a tap). */
export async function register(name) {
  const { token, options } = await api('/auth/register/options', { method: 'POST', body: { name } });
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: { ...options, challenge: bytes(options.challenge), user: { ...options.user, id: bytes(options.user.id) } } });
  } catch (e) { throw friendly(e); }
  const r = await api('/auth/register/verify', { method: 'POST', body: { token, credential: {
    id: cred.id, type: cred.type,
    response: { clientDataJSON: b64u(cred.response.clientDataJSON), attestationObject: b64u(cred.response.attestationObject) },
  } } });
  set(SESSION, r.session);
  keep(r);
  return r.profile;
}

/** Signs in with a passkey on this phone (call from a tap). */
export async function signIn() {
  const { token, options } = await api('/auth/login/options', { method: 'POST', body: {} });
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: { ...options, challenge: bytes(options.challenge) } });
  } catch (e) { throw friendly(e); }
  const r = await api('/auth/login/verify', { method: 'POST', body: { token, credential: {
    id: cred.id, type: cred.type,
    response: {
      clientDataJSON: b64u(cred.response.clientDataJSON), authenticatorData: b64u(cred.response.authenticatorData),
      signature: b64u(cred.response.signature), userHandle: cred.response.userHandle ? b64u(cred.response.userHandle) : null,
    },
  } } });
  set(SESSION, r.session);
  keep(r);
  return r.profile;
}

export function signOut() { for (const k of [SESSION, PROFILE, 'accountId', 'premium']) set(k, null); }

export async function loadProfile() { const r = await api('/me'); keep(r); return r.profile; }
export async function saveProfile(changes) { const r = await api('/me', { method: 'PUT', body: changes }); set(PROFILE, r.profile); return r.profile; }
export async function deleteAccount() { await api('/me', { method: 'DELETE' }); signOut(); }

/** Two-way sync: merges the server's copy into this phone's, then sends the merged copy back. */
export async function syncNow() {
  const remote = await api('/sync');
  const merged = mergeSnapshots(readSnapshot(), remote.data ?? {});
  writeSnapshot(merged);
  const r = await api('/sync', { method: 'PUT', body: { data: merged } });
  set('lastSync', r.updatedAt);
  return r.updatedAt;
}
export const lastSync = () => get('lastSync');

/** A square JPEG of at most `size` pixels from a picked image file, as a data URL (for the profile photo). */
export async function photoDataUrl(file, size = 256) {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.85);
}
