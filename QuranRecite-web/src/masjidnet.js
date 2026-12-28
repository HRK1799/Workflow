// The masjid network, from the app's server (QuranRecite-push/src/masjid.js): finding verified masjids, following
// them, and going back to a masjid page after signing in. The list of masjids you follow is kept on this phone; the
// server gets only this phone's push address for each one, never your name or account.
import { api } from './account.js';
import { PUSH_URL, pushState, enablePush } from './push.js';
import { getLang } from './masjidtext.js';

const BASE = import.meta.env.BASE_URL;
const FOLLOWS = 'masjidFollows';
const SYNCED = 'masjidFollowSync';
const RETURN = 'afterSignIn';
const get = (k) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } };

export const networkAvailable = () => Boolean(PUSH_URL);
export const pageUrl = (id) => `${BASE}masjid.html?m=${id}`;
export const publicUrl = (id) => new URL(pageUrl(id), location.origin).href;
export const deskUrl = (rest = '') => `${BASE}masjid-desk.html${rest}`;

const post = (path, body = {}) => api(path, { method: 'POST', body });
export const net = {
  near: (area) => api(`/masjids?area=${area}`).then((r) => r.masjids),
  search: (q) => api(`/masjids/search?q=${encodeURIComponent(q)}`).then((r) => r.masjids),
  one: (id) => api(`/masjids/${id}`).then((r) => r.masjid),
  report: (id, b) => post(`/masjids/${id}/report`, b),
  mine: () => api('/masjids/mine'),
  register: (b) => post('/masjids', b).then((r) => r.masjid),
  join: (token) => post('/masjids/join', { token }),
  times: (id, times, from) => api(`/masjids/${id}/times`, { method: 'PUT', body: { times, from } }),
  confirm: (id) => post(`/masjids/${id}/confirm`).then((r) => r.masjid),
  dropNext: (id) => api(`/masjids/${id}/next`, { method: 'DELETE' }).then((r) => r.masjid),
  details: (id, b) => api(`/masjids/${id}/details`, { method: 'PUT', body: b }).then((r) => r.masjid),
  team: (id) => api(`/masjids/${id}/team`),
  invite: (id, role, name) => post(`/masjids/${id}/invites`, { role, name }),
  cancelInvite: (id, i) => api(`/masjids/${id}/invites/${i}`, { method: 'DELETE' }),
  removeMember: (id, uid) => api(`/masjids/${id}/members/${uid}`, { method: 'DELETE' }),
  reportDone: (id, r) => post(`/masjids/${id}/reports/${r}`),
  accounts: (id) => api(`/masjids/${id}/accounts`).then((r) => r.accounts),
  book: (id, month = '') => api(`/masjids/${id}/book?month=${month}`),
  bookSetup: (id, b) => post(`/masjids/${id}/book`, b),
  bookChange: (id, b) => api(`/masjids/${id}/book`, { method: 'PUT', body: b }),
  enter: (id, b) => post(`/masjids/${id}/entries`, b),
  entry: (id, n, what, reason) => post(`/masjids/${id}/entries/${n}`, { do: what, reason }),
  closeMonth: (id, b) => post(`/masjids/${id}/close`, b),
  bookExport: (id, from, to) => api(`/masjids/${id}/export?from=${from}&to=${to}`).then((r) => r.entries),
  admin: (status) => api(`/masjids/admin?status=${status}`),
  decide: (id, b) => post(`/masjids/${id}/decide`, b),
};

// ---- Following ----
export const follows = () => { const l = get(FOLLOWS); return Array.isArray(l) ? l.filter((x) => /^m[a-z0-9]{9}$/.test(x?.id)) : []; };
export const isFollowing = (id) => follows().some((x) => x.id === id);
async function subscription() {
  const reg = await navigator.serviceWorker?.getRegistration(BASE);
  return (await reg?.pushManager?.getSubscription()) ?? null;
}
const send = (id, sub) => post(`/masjids/${id}/follow`, { subscription: sub.toJSON(), lang: getLang() });

/**
 * Follows a masjid (call from a tap: it may ask for notifications). It is kept on this phone whatever the answer.
 * Returns 'on', 'needs-home-screen' (iPhone, in Safari) or 'no-push'.
 */
export async function follow(m) {
  set(FOLLOWS, [...follows().filter((x) => x.id !== m.id), { id: m.id, name: m.name }]);
  const state = await pushState();
  if (state === 'needs-home-screen') return state;
  if (state !== 'on' && state !== 'off') return 'no-push';
  try { await send(m.id, await enablePush()); return 'on'; } catch { return 'no-push'; }
}
export async function unfollow(id) {
  set(FOLLOWS, follows().filter((x) => x.id !== id));
  const sub = await subscription().catch(() => null);
  if (sub) await post(`/masjids/${id}/unfollow`, { endpoint: sub.endpoint }).catch(() => {});
}
/** Once a day, or when this phone's push address or language has changed: tells the server again what it follows. */
export async function refreshFollows() {
  const list = follows();
  if (!list.length || !networkAvailable()) return;
  const sub = await subscription().catch(() => null);
  if (!sub) return;
  const mark = `${sub.endpoint}|${getLang()}|${new Date().toDateString()}|${list.map((x) => x.id).join()}`;
  if (get(SYNCED) === mark) return;
  const done = await Promise.allSettled(list.map((x) => send(x.id, sub)));
  if (done.every((r) => r.status === 'fulfilled' || r.reason?.status === 404)) set(SYNCED, mark);
}

// ---- Coming back after signing in ----
const PAGES = ['masjid.html', 'masjid-desk.html'];
/** Goes to the app's sign-in page, remembering this page and where it was. */
export function signInFirst(page) {
  set(RETURN, { page, rest: location.search + location.hash, at: Date.now() });
  location.href = BASE;
}
/** In the app, once signed in: goes back to the page that asked for it. Returns whether it is going. */
export function returnAfterSignIn() {
  const r = get(RETURN);
  if (!r) return false;
  set(RETURN, null);
  if (!PAGES.includes(r.page) || !(Date.now() - r.at < 3600000) || !/^(\?[^#]*)?(#.*)?$/.test(r.rest || '')) return false;
  location.replace(`${BASE}${r.page}${r.rest || ''}`);
  return true;
}
