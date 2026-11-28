// Push notifications: the service worker, the push subscription and the schedule sent to the push server
// (QuranRecite-push). Only reminder times and texts are sent, with the subscription; never the location.
export const PUSH_URL = (import.meta.env.VITE_PUSH_URL || '').replace(/\/$/, '');
const BASE = import.meta.env.BASE_URL;

export const pushConfigured = () => Boolean(PUSH_URL);
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const keyBytes = (b64u) => Uint8Array.from(atob(b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4)), (c) => c.charCodeAt(0));

export function registerWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => null);
}

/** Where things stand: 'on', 'off', 'blocked', 'needs-home-screen', 'unsupported' or 'not-configured'. */
export async function pushState() {
  if (!pushConfigured()) return 'not-configured';
  if (isIOS() && !isStandalone()) return 'needs-home-screen';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** Asks for permission (call from a tap) and subscribes. */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications were not allowed. You can allow them in Settings › Notifications › Quran Recite.');
  const reg = (await registerWorker()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  const { publicKey } = await (await fetch(`${PUSH_URL}/vapid`)).json();
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch(`${PUSH_URL}/unsubscribe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  await sub.unsubscribe();
}

/** Sends the next reminders to the push server (replacing what it had). */
export async function syncSchedule(reminders) {
  if (!pushConfigured() || !pushSupported()) return { ok: false };
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return { ok: false };
  const res = await fetch(`${PUSH_URL}/schedule`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON(), reminders: reminders.map(({ at, title, body, tag, kind, level, prayer }) => ({ at, title, body, tag, kind, level, prayer })) }),
  });
  return res.ok ? res.json() : { ok: false };
}
