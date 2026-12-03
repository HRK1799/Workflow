// Quran Recite push server (Cloudflare Worker + Durable Objects). The app sends each phone's next reminders (time,
// title, text; never a location) and its push subscription; a Durable Object per phone sets an alarm for the next
// one and sends it as an encrypted Web Push. The VAPID key pair is made on first use and kept in a Durable Object.
import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, sendPush, b64u, fromB64u } from './webpush.js';
import { verifyRegistration, verifyAuthentication } from './webauthn.js';
import { signToken, readToken, newSecret } from './tokens.js';
import { verifySignature, premiumFromEvent, isPremium, newer } from './billing.js';

const SUBJECT = 'https://hrk1799.github.io/Workflow/';
const MAX_ITEMS = 200;
const MAX_AHEAD_MS = 7 * 24 * 3600000;

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  return allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', vary: 'origin' } : null;
}
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });

async function idFor(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Checks and trims what the app sent. */
export function cleanSchedule(body, now = Date.now()) {
  const sub = body?.subscription;
  if (!sub?.endpoint?.startsWith('https://') || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error('a push subscription is needed');
  const items = (Array.isArray(body.reminders) ? body.reminders : [])
    .filter((r) => Number.isFinite(r.at) && r.at > now - 60000 && r.at < now + MAX_AHEAD_MS)
    .slice(0, MAX_ITEMS)
    .map((r) => ({ at: r.at, title: String(r.title ?? '').slice(0, 80), body: String(r.body ?? '').slice(0, 200), tag: String(r.tag ?? '').slice(0, 80), kind: ['water', 'adhkar'].includes(r.kind) ? r.kind : 'salat', set: ['morning', 'evening'].includes(r.set) ? r.set : undefined, level: ['easy', 'medium', 'hard'].includes(r.level) ? r.level : 'easy', prayer: r.prayer ? String(r.prayer).slice(0, 12) : undefined }))
    .sort((a, b) => a.at - b.at);
  return { subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, items };
}

const MAX_PHOTO = 150_000;
const MAX_SYNC = 500_000;

/** Checks the editable profile fields. */
export function cleanProfile(b) {
  const out = {};
  if (b.name !== undefined) { const n = String(b.name).trim().slice(0, 60); if (!n) throw new Error('a name is needed'); out.name = n; }
  if (b.photo !== undefined) {
    if (b.photo !== null && !(typeof b.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.photo) && b.photo.length <= MAX_PHOTO)) throw new Error('the photo must be a small JPEG, PNG or WebP');
    out.photo = b.photo;
  }
  if (b.goals !== undefined) {
    const g = b.goals ?? {};
    out.goals = { dailyAyat: Math.max(0, Math.min(100, Math.round(Number(g.dailyAyat) || 0))), memorise: String(g.memorise ?? '').slice(0, 120), reciter: String(g.reciter ?? '').slice(0, 60) };
  }
  if (b.location !== undefined) {
    const l = b.location;
    if (l === null) out.location = null;
    else {
      const lat = Number(l.lat), lng = Number(l.lng);
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new Error('the location is not valid');
      out.location = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000, method: String(l.method ?? 'MWL').slice(0, 12), asr: Number(l.asr) === 2 ? 2 : 1 };
    }
  }
  return out;
}

/** What the app is told about Premium: on or off, and the dates and link to show. */
const premiumView = (p, now) => (p ? { active: isPremium(p, now), status: p.status, plan: p.plan, renewsAt: p.renewsAt, endsAt: p.endsAt, portal: p.portal, test: p.test } : { active: false });

/** Lemon Squeezy's webhook: a signed server-to-server call (no browser origin), so it comes before the CORS check. */
async function billingWebhook(request, env) {
  const raw = await request.text();
  if (!(await verifySignature(env.LEMONSQUEEZY_WEBHOOK_SECRET, raw, request.headers.get('x-signature')))) return new Response('bad signature', { status: 401 });
  let event;
  try { event = JSON.parse(raw); } catch { return new Response('bad body', { status: 400 }); }
  const change = premiumFromEvent(event, env.LEMONSQUEEZY_STORE_ID);
  if (!change) return new Response('ok'); // a donation, another store, or a purchase without an account
  const user = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`user:${change.uid}`));
  const account = await user.get('account');
  if (!account) return new Response('ok'); // the account was deleted
  account.premium = newer(account.premium, change.premium);
  await user.put('account', account);
  return new Response('ok');
}

async function accountRoutes(request, env, path, headers) {
  const origin = request.headers.get('origin');
  const rpId = new URL(origin).hostname;
  const store = (name) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(name));
  const secret = fromB64u(await store('server-secret').secret());
  const now = Date.now();
  const body = request.method === 'GET' || request.method === 'DELETE' ? {} : await request.json();
  const session = async () => {
    const p = await readToken(secret, (request.headers.get('authorization') || '').replace(/^Bearer /, ''), 'session');
    if (!p) throw Object.assign(new Error('please sign in again'), { status: 401 });
    return p.uid;
  };
  const sessionFor = (uid) => signToken(secret, { kind: 'session', uid, exp: now + 30 * 24 * 3600000 });

  if (path === '/auth/register/options' && request.method === 'POST') {
    const name = String(body.name ?? '').trim().slice(0, 60);
    if (!name) throw new Error('a name is needed');
    const uid = b64u(crypto.getRandomValues(new Uint8Array(16)));
    const challenge = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const token = await signToken(secret, { kind: 'register', uid, name, challenge, origin, exp: now + 5 * 60000 });
    return json({ token, options: {
      challenge, rp: { id: rpId, name: 'Quran Recite' }, user: { id: uid, name, displayName: name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
      attestation: 'none', timeout: 120000,
    } }, 200, headers);
  }
  if (path === '/auth/register/verify' && request.method === 'POST') {
    const p = await readToken(secret, body.token, 'register');
    if (!p || p.origin !== origin) throw new Error('this sign-up expired, please try again');
    const reg = await verifyRegistration(body.credential, { challenge: p.challenge, origin, rpId });
    await store(`cred:${reg.credentialId}`).put('uid', p.uid);
    await store(`user:${p.uid}`).put('account', { profile: { name: p.name, photo: null, goals: { dailyAyat: 0, memorise: '', reciter: '' }, location: null }, created: now, rpId, creds: { [reg.credentialId]: { publicKey: reg.publicKey, signCount: reg.signCount } } });
    return json({ session: await sessionFor(p.uid), id: p.uid, profile: { name: p.name }, premium: { active: false } }, 200, headers);
  }
  if (path === '/auth/login/options' && request.method === 'POST') {
    const challenge = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const token = await signToken(secret, { kind: 'login', challenge, origin, exp: now + 5 * 60000 });
    return json({ token, options: { challenge, rpId, userVerification: 'preferred', timeout: 120000 } }, 200, headers);
  }
  if (path === '/auth/login/verify' && request.method === 'POST') {
    const p = await readToken(secret, body.token, 'login');
    if (!p || p.origin !== origin) throw new Error('this sign-in expired, please try again');
    const credId = String(body.credential?.id ?? '');
    const uid = await store(`cred:${credId}`).get('uid');
    if (!uid) throw new Error('this passkey has no account here (it may have been deleted)');
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    const cred = account?.creds?.[credId];
    if (!cred) throw new Error('this passkey has no account here');
    const signCount = await verifyAuthentication(body.credential, { challenge: p.challenge, origin, rpId, publicKey: cred.publicKey, signCount: cred.signCount });
    account.creds[credId].signCount = signCount;
    await user.put('account', account);
    return json({ session: await sessionFor(uid), id: uid, profile: account.profile, premium: premiumView(account.premium, now) }, 200, headers);
  }
  if (path === '/me') {
    const uid = await session();
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    if (!account) throw Object.assign(new Error('this account no longer exists'), { status: 401 });
    if (request.method === 'GET') return json({ id: uid, profile: account.profile, premium: premiumView(account.premium, now) }, 200, headers);
    if (request.method === 'PUT') {
      account.profile = { ...account.profile, ...cleanProfile(body) };
      await user.put('account', account);
      return json({ profile: account.profile }, 200, headers);
    }
    if (request.method === 'DELETE') {
      for (const credId of Object.keys(account.creds ?? {})) await store(`cred:${credId}`).clear();
      await user.clear();
      return json({ ok: true, deleted: true }, 200, headers);
    }
  }
  if (path === '/sync') {
    const uid = await session();
    const user = store(`user:${uid}`);
    if (request.method === 'GET') return json((await user.get('sync')) ?? { data: null, updatedAt: 0 }, 200, headers);
    if (request.method === 'PUT') {
      const text = JSON.stringify(body.data ?? null);
      if (text.length > MAX_SYNC) throw new Error('too much to sync');
      const record = { data: body.data ?? null, updatedAt: now };
      await user.put('sync', record);
      return json({ ok: true, updatedAt: now }, 200, headers);
    }
  }
  return null;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/billing/webhook' && request.method === 'POST') return billingWebhook(request, env);
    const headers = cors(request.headers.get('origin') || '', env);
    if (!headers) return new Response('origin not allowed', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const path = new URL(request.url).pathname;
    try {
      if (path.startsWith('/auth/') || path === '/me' || path === '/sync') {
        const r = await accountRoutes(request, env, path, headers);
        if (r) return r;
      }
      if (path === '/vapid' && request.method === 'GET') {
        const keys = env.PHONES.get(env.PHONES.idFromName('vapid-keys'));
        return json({ publicKey: await keys.vapidPublicKey() }, 200, headers);
      }
      if (path === '/schedule' && request.method === 'POST') {
        const { subscription, items } = cleanSchedule(await request.json());
        const phone = env.PHONES.get(env.PHONES.idFromName(await idFor(subscription.endpoint)));
        await phone.setSchedule(subscription, items);
        return json({ ok: true, scheduled: items.length, next: items[0]?.at ?? null }, 200, headers);
      }
      if (path === '/unsubscribe' && request.method === 'POST') {
        const { endpoint } = await request.json();
        await env.PHONES.get(env.PHONES.idFromName(await idFor(String(endpoint)))).clear();
        return json({ ok: true }, 200, headers);
      }
      return json({ error: 'not found' }, 404, headers);
    } catch (e) {
      return json({ error: e.message }, e.status ?? 400, headers);
    }
  },
};

export class Phone extends DurableObject {
  /** The one VAPID key pair (kept in the 'vapid-keys' object). */
  async vapid() {
    let v = await this.ctx.storage.get('vapid');
    if (!v) { v = await generateVapidKeys(); await this.ctx.storage.put('vapid', v); }
    return v;
  }
  async vapidPublicKey() { return (await this.vapid()).publicKey; }

  async setSchedule(subscription, items) {
    await this.ctx.storage.put({ subscription, items });
    if (items.length) await this.ctx.storage.setAlarm(items[0].at);
    else await this.ctx.storage.deleteAlarm();
  }

  async clear() {
    await this.ctx.storage.deleteAll();
  }

  async alarm() {
    const subscription = await this.ctx.storage.get('subscription');
    let items = (await this.ctx.storage.get('items')) ?? [];
    if (!subscription) return;
    const now = Date.now();
    const due = items.filter((r) => r.at <= now + 30000);
    items = items.filter((r) => r.at > now + 30000);
    const vapid = await this.env.PHONES.get(this.env.PHONES.idFromName('vapid-keys')).vapid();
    for (const r of due) {
      if (now - r.at > 15 * 60000) continue; // too late to be useful
      const status = await sendPush(subscription, JSON.stringify(r), vapid, SUBJECT);
      if (status === 404 || status === 410) { await this.clear(); return; }
    }
    await this.ctx.storage.put('items', items);
    if (items.length) await this.ctx.storage.setAlarm(items[0].at);
  }
}

/** Accounts: one object per user ('user:<id>'), one per passkey ('cred:<id>' to its user), and 'server-secret'. */
export class Account extends DurableObject {
  async get(key) { return this.ctx.storage.get(key); }
  async put(key, value) { await this.ctx.storage.put(key, value); }
  async clear() { await this.ctx.storage.deleteAll(); }
  async secret() {
    let s = await this.ctx.storage.get('secret');
    if (!s) { s = newSecret(); await this.ctx.storage.put('secret', s); }
    return s;
  }
}
