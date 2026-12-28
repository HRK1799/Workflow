// Read Quran push server (Cloudflare Worker + Durable Objects). The app sends each phone's next reminders (time,
// title, text; never a location) and its push subscription; a Durable Object per phone sets an alarm for the next
// one and sends it as an encrypted Web Push. The VAPID key pair is made on first use and kept in a Durable Object.
import { DurableObject } from 'cloudflare:workers';
import { generateVapidKeys, sendPush, b64u, fromB64u } from './webpush.js';
import { verifyRegistration, verifyAuthentication } from './webauthn.js';
import { signToken, readToken, newSecret } from './tokens.js';
import { verifySignature, premiumFromEvent, isPremium, newer } from './billing.js';
import { normEmail, passwordProblem, hashPassword, checkPassword, newCode, checkCode, codeEmail, sendEmail, RESEND_GAP_MS, LOGIN_FAILS, LOCK_MS } from './auth.js';
import { qaRoutes, deskClient, DeskStore, AUDIT_KEEP_MS } from './qa.js';
import { runBackup } from './backup.js';
import { BookStore, BOOK_CALLS, bookClient } from './book.js';
import { masjidRoutes, directoryClient, DirectoryStore, FollowerStore, sendTo } from './masjid.js';

const SUBJECT = 'https://readquranmajid.com/';
const MAX_ITEMS = 200;
const MAX_AHEAD_MS = 7 * 24 * 3600000;

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  return allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, authorization, x-file-name', vary: 'origin' } : null;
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
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const CARD_FIELDS = ['name', 'photo', 'bloodGroup', 'age', 'phone', 'emergency', 'medical', 'place'];
const text = (v, n) => String(v ?? '').trim().slice(0, n);
/** A phone number as typed (+91 98765 43210), or '' for none; throws when it is not a phone number. */
function phone(v, what = 'the phone number') {
  const p = text(v, 24);
  if (p && !/^\+?[0-9][0-9 ()-]{5,22}$/.test(p)) throw new Error(`${what} should be digits, with + and the country code`);
  return p;
}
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
  if (b.phone !== undefined) out.phone = phone(b.phone);
  if (b.place !== undefined) out.place = text(b.place, 80);
  if (b.bloodGroup !== undefined) {
    if (b.bloodGroup && !BLOOD_GROUPS.includes(b.bloodGroup)) throw new Error('choose a blood group from the list');
    out.bloodGroup = b.bloodGroup || '';
  }
  if (b.gender !== undefined) out.gender = ['male', 'female'].includes(b.gender) ? b.gender : '';
  if (b.dob !== undefined) {
    const d = text(b.dob, 10);
    if (d) {
      const t = Date.parse(`${d}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(t < Date.now()) || t < Date.parse('1900-01-01')) throw new Error('the date of birth is not valid');
    }
    out.dob = d;
  }
  if (b.medical !== undefined) out.medical = text(b.medical, 160);
  if (b.emergency !== undefined) {
    const e = b.emergency ?? {};
    const em = { name: text(e.name, 60), relation: text(e.relation, 30), phone: phone(e.phone, 'the emergency phone number') };
    out.emergency = em.name || em.phone ? em : null;
  }
  if (b.card !== undefined) {
    const c = b.card ?? {};
    out.card = Object.fromEntries(CARD_FIELDS.map((k) => [k, Boolean(c[k])]));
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

/** What the app is told about an account: the profile, and the sign-in details it shows (never the password hash). */
export const accountView = (a) => ({
  ...a.profile, email: a.email || '', emailVerified: Boolean(a.emailVerified), hasPassword: Boolean(a.pw),
  passkeys: Object.keys(a.creds ?? {}).length, created: a.created,
});
const fail = (message, status = 400, extra = {}) => Object.assign(new Error(message), { status, extra });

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
    if ((await store(`user:${p.uid}`).get('account'))?.disabled) throw Object.assign(new Error('this account has been disabled; contact the app\'s admin'), { status: 403 });
    return p.uid;
  };
  // The admin's list of users: kept up to date when someone signs in or opens the app.
  // The history log: sign-ins and security changes of an account (never what it reads or recites).
  const security = (uid, a, action, detail = null) => deskClient(env)?.log({ at: now, kind: 'security', actor: uid, actorName: a?.profile?.name || a?.email || '', action, target: uid, detail }).catch(() => {});
  const touch = (uid, a) => deskClient(env)?.touchUser({ uid, name: a.profile?.name, email: a.email, kind: a.pw ? 'email' : 'passkey', created: a.created, seen: now }).catch(() => {});
  const sessionFor = (uid) => signToken(secret, { kind: 'session', uid, exp: now + 30 * 24 * 3600000 });
  const signedIn = async (uid, account) => {
    if (account.disabled) throw fail('this account has been disabled; contact the app\'s admin', 403);
    await touch(uid, account);
    return signedInJson(uid, account);
  };
  const signedInJson = async (uid, account) => json({ session: await sessionFor(uid), id: uid, profile: accountView(account), premium: premiumView(account.premium, now) }, 200, headers);
  // Email accounts: 'email:<address>' points to its user, like 'cred:<id>' for a passkey.
  const byEmail = async (raw) => {
    const email = normEmail(raw);
    if (!email) throw fail('enter a valid email address');
    const uid = await store(`email:${email}`).get('uid');
    const user = uid ? store(`user:${uid}`) : null;
    const account = user ? await user.get('account') : null;
    return { email, uid: account ? uid : null, user, account };
  };
  /** Sends a code (purpose 'verify' or 'reset'), at most one a minute. */
  const sendCode = async (uid, user, account, purpose) => {
    if (account.code?.purpose === purpose && now - account.code.sent < RESEND_GAP_MS) {
      throw fail(`a code was just sent; you can ask for another in ${Math.ceil((RESEND_GAP_MS - (now - account.code.sent)) / 1000)} s`, 429);
    }
    const { code, kept } = await newCode(uid, purpose, now);
    await sendEmail(env, account.email, codeEmail(code, purpose, account.profile?.name));
    account.code = kept;
    await user.put('account', account);
  };
  /** Checks a code; on a wrong one counts the try and says how many are left. */
  const useCode = async (uid, user, account, purpose, code) => {
    const r = await checkCode(account.code, uid, purpose, code, now);
    if (r === 'ok') { delete account.code; return; }
    if (r === 'wrong') {
      account.code.tries += 1;
      await user.put('account', account);
      const left = 5 - account.code.tries;
      throw fail(left > 0 ? `that code is not right (${left} ${left === 1 ? 'try' : 'tries'} left)` : 'that code is not right; send a new one');
    }
    throw fail(r === 'expired' ? 'this code has expired; send a new one' : 'send a code first');
  };
  const newProfile = (name) => ({ name, photo: null, goals: { dailyAyat: 0, memorise: '', reciter: '' }, location: null });

  if (path === '/auth/email/signup' && request.method === 'POST') {
    const name = text(body.name, 60);
    if (!name) throw fail('enter your name');
    const problem = passwordProblem(body.password);
    if (problem) throw fail(problem);
    let { email, uid, user, account } = await byEmail(body.email);
    if (account?.emailVerified) throw fail('an account with this email already exists: sign in instead', 409);
    if (!account) {
      // A new account (or one whose earlier sign-up was never verified and has been removed).
      uid = b64u(crypto.getRandomValues(new Uint8Array(16)));
      user = store(`user:${uid}`);
      account = { profile: newProfile(name), created: now, rpId, creds: {} };
      await store(`email:${email}`).put('uid', uid);
    }
    account.profile.name = name;
    account.email = email;
    account.emailVerified = false;
    account.pw = await hashPassword(String(body.password));
    await user.put('account', account);
    if (!(account.code?.purpose === 'verify' && now - account.code.sent < RESEND_GAP_MS)) await sendCode(uid, user, account, 'verify');
    return json({ pending: true, email }, 200, headers);
  }
  if (path === '/auth/email/verify' && request.method === 'POST') {
    const { uid, user, account } = await byEmail(body.email);
    if (!account) throw fail('there is no account with this email; create one first');
    await useCode(uid, user, account, 'verify', body.code);
    const firstTime = !account.emailVerified;
    account.emailVerified = true;
    await user.put('account', account);
    await security(uid, account, firstTime ? 'account.verified' : 'email.verified', { email: account.email });
    return signedIn(uid, account);
  }
  if (path === '/auth/email/resend' && request.method === 'POST') {
    const purpose = body.purpose === 'reset' ? 'reset' : 'verify';
    const { uid, user, account } = await byEmail(body.email);
    if (account && !(purpose === 'verify' && account.emailVerified)) await sendCode(uid, user, account, purpose);
    return json({ ok: true }, 200, headers);
  }
  if (path === '/auth/email/login' && request.method === 'POST') {
    const { uid, user, account } = await byEmail(body.email);
    const wrong = () => fail('the email or password is not right', 401);
    if (!account?.pw) throw wrong();
    if (account.lockUntil > now) throw fail(`too many tries; try again in ${Math.ceil((account.lockUntil - now) / 60000)} min, or reset your password`, 429);
    if (!(await checkPassword(body.password, account.pw))) {
      account.fails = (account.fails || 0) + 1;
      const locked = account.fails >= LOGIN_FAILS;
      if (locked) { account.lockUntil = now + LOCK_MS; account.fails = 0; }
      await user.put('account', account);
      await security(uid, account, locked ? 'login.locked' : 'login.failed', { method: 'password' });
      throw wrong();
    }
    account.fails = 0;
    if (!account.emailVerified) {
      // The password is right but the address was never verified: send a code (unless one was just sent).
      if (!(account.code?.purpose === 'verify' && now - account.code.sent < RESEND_GAP_MS)) await sendCode(uid, user, account, 'verify');
      else await user.put('account', account);
      throw fail('verify your email first: we sent you a code', 403, { needsVerify: true, email: account.email });
    }
    await user.put('account', account);
    await security(uid, account, 'login', { method: 'password' });
    return signedIn(uid, account);
  }
  if (path === '/auth/password/forgot' && request.method === 'POST') {
    const { uid, user, account } = await byEmail(body.email);
    // The same answer whether or not there is an account, so the form does not tell who has one.
    if (account) await sendCode(uid, user, account, 'reset').catch((e) => { if (e.status !== 429) throw e; });
    return json({ ok: true }, 200, headers);
  }
  if (path === '/auth/password/reset' && request.method === 'POST') {
    const problem = passwordProblem(body.password);
    if (problem) throw fail(problem);
    const { uid, user, account } = await byEmail(body.email);
    if (!account) throw fail('that code is not right');
    await useCode(uid, user, account, 'reset', body.code);
    account.pw = await hashPassword(String(body.password));
    account.mustChange = false;
    account.emailVerified = true; // the code reached this inbox
    account.fails = 0; delete account.lockUntil;
    await user.put('account', account);
    await security(uid, account, 'password.reset');
    return signedIn(uid, account);
  }

  if (path === '/auth/register/options' && request.method === 'POST') {
    const name = String(body.name ?? '').trim().slice(0, 60);
    if (!name) throw new Error('a name is needed');
    const uid = b64u(crypto.getRandomValues(new Uint8Array(16)));
    const challenge = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const token = await signToken(secret, { kind: 'register', uid, name, challenge, origin, exp: now + 5 * 60000 });
    return json({ token, options: {
      challenge, rp: { id: rpId, name: 'Read Quran' }, user: { id: uid, name, displayName: name },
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
    await security(p.uid, { profile: { name: p.name } }, 'account.created', { method: 'passkey' });
    return json({ session: await sessionFor(p.uid), id: p.uid, profile: { name: p.name, email: '', emailVerified: false, hasPassword: false, passkeys: 1, created: now }, premium: { active: false } }, 200, headers);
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
    await security(uid, account, 'login', { method: 'passkey' });
    return signedIn(uid, account);
  }
  if (path === '/me/password' && request.method === 'POST') {
    const uid = await session();
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    if (account.pw && !(await checkPassword(body.current, account.pw))) throw fail('your current password is not right');
    const problem = passwordProblem(body.password);
    if (problem) throw fail(problem);
    account.pw = await hashPassword(String(body.password));
    const wasFirst = Boolean(account.mustChange);
    account.mustChange = false; // a mufti's first password, given by the admin, is now their own
    await user.put('account', account);
    await security(uid, account, wasFirst ? 'password.first-changed' : 'password.changed');
    return json({ ok: true, profile: accountView(account) }, 200, headers);
  }
  if (path === '/me/email' && request.method === 'POST') {
    // Adds or changes the account's email (a passkey account, or a new address); a code verifies it.
    const uid = await session();
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    const email = normEmail(body.email);
    if (!email) throw fail('enter a valid email address');
    const other = await store(`email:${email}`).get('uid');
    if (other && other !== uid) {
      const o = await store(`user:${other}`).get('account');
      if (o?.emailVerified) throw fail('another account already uses this email', 409);
    }
    if (!account.pw) {
      const problem = passwordProblem(body.password);
      if (problem) throw fail(problem);
      account.pw = await hashPassword(String(body.password));
    }
    if (account.email && account.email !== email) await store(`email:${account.email}`).clear();
    await store(`email:${email}`).put('uid', uid);
    account.email = email;
    account.emailVerified = false;
    delete account.code;
    await sendCode(uid, user, account, 'verify');
    await security(uid, account, 'email.changed', { email });
    return json({ pending: true, email, profile: accountView(account) }, 200, headers);
  }
  if (path === '/me/passkey/options' && request.method === 'POST') {
    const uid = await session();
    const account = await store(`user:${uid}`).get('account');
    const challenge = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const token = await signToken(secret, { kind: 'addkey', uid, challenge, origin, exp: now + 5 * 60000 });
    const name = account.email || account.profile.name;
    return json({ token, options: {
      challenge, rp: { id: rpId, name: 'Read Quran' }, user: { id: uid, name, displayName: account.profile.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
      excludeCredentials: Object.keys(account.creds ?? {}).map((id) => ({ type: 'public-key', id })),
      attestation: 'none', timeout: 120000,
    } }, 200, headers);
  }
  if (path === '/me/passkey/verify' && request.method === 'POST') {
    const uid = await session();
    const p = await readToken(secret, body.token, 'addkey');
    if (!p || p.origin !== origin || p.uid !== uid) throw fail('this request expired, please try again');
    const reg = await verifyRegistration(body.credential, { challenge: p.challenge, origin, rpId });
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    account.creds = { ...account.creds, [reg.credentialId]: { publicKey: reg.publicKey, signCount: reg.signCount } };
    await store(`cred:${reg.credentialId}`).put('uid', uid);
    await user.put('account', account);
    await security(uid, account, 'passkey.added');
    return json({ ok: true, profile: accountView(account) }, 200, headers);
  }
  if (path === '/me') {
    const uid = await session();
    const user = store(`user:${uid}`);
    const account = await user.get('account');
    if (!account) throw Object.assign(new Error('this account no longer exists'), { status: 401 });
    if (request.method === 'GET') { await touch(uid, account); return json({ id: uid, profile: accountView(account), premium: premiumView(account.premium, now) }, 200, headers); }
    if (request.method === 'PUT') {
      account.profile = { ...account.profile, ...cleanProfile(body) };
      await user.put('account', account);
      await touch(uid, account);
      return json({ profile: accountView(account) }, 200, headers);
    }
    if (request.method === 'DELETE') {
      // Their questions and files go too (an answer to a question is the asker's to keep or delete).
      const desk = deskClient(env);
      if (desk) { for (const key of await desk.removeUser(uid)) await env.FILES?.delete(key); await desk.dropUser(uid); }
      const dir = directoryClient(env); // out of every masjid's team; a verified masjid itself stays
      if (dir) {
        for (const mid of await dir.bookkeeper(uid)) for (const key of await bookClient(env, mid).removeUser(uid)) await env.FILES?.delete(key);
        for (const key of await dir.removeUser(uid)) await env.FILES?.delete(key);
      }
      await security(uid, {}, 'account.deleted'); // with no name: only that an account was deleted, and when
      for (const credId of Object.keys(account.creds ?? {})) await store(`cred:${credId}`).clear();
      if (account.email) await store(`email:${account.email}`).clear();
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
  /** The nightly backup (the cron in wrangler.toml). */
  async scheduled(event, env, ctx) {
    const now = Date.now();
    ctx.waitUntil(Promise.all([runBackup(env, now), deskClient(env)?.pruneHistory(now - AUDIT_KEEP_MS).catch(() => 0)]));
  },
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/billing/webhook' && request.method === 'POST') return billingWebhook(request, env);
    // A file of Ask a Mufti, opened by <img>, <audio> or a link (no Origin header): its signed, short-lived address
    // is the permission, so it comes before the CORS check.
    if (new URL(request.url).pathname === '/qa/file' && request.method === 'GET') {
      const store = (name) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(name));
      const secret = fromB64u(await store('server-secret').secret());
      return (await qaRoutes({ request, env, path: '/qa/file', headers: {}, store, secret, now: Date.now(), sessionUid: async () => null }));
    }
    const headers = cors(request.headers.get('origin') || '', env);
    if (!headers) return new Response('origin not allowed', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const path = new URL(request.url).pathname;
    try {
      if (path.startsWith('/auth/') || path === '/me' || path.startsWith('/me/') || path === '/sync') {
        const r = await accountRoutes(request, env, path, headers);
        if (r) return r;
      }
      if (path.startsWith('/qa/') || path.startsWith('/admin/') || path === '/masjids' || path.startsWith('/masjids/')) {
        const store = (name) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName(name));
        const secret = fromB64u(await store('server-secret').secret());
        const sessionUid = async () => {
          const p = await readToken(secret, (request.headers.get('authorization') || '').replace(/^Bearer /, ''), 'session');
          if (!p) throw Object.assign(new Error('please sign in again'), { status: 401 });
          if ((await store(`user:${p.uid}`).get('account'))?.disabled) throw Object.assign(new Error('this account has been disabled; contact the app\'s admin'), { status: 403 });
          return p.uid;
        };
        const r = await (path.startsWith('/masjids') ? masjidRoutes : qaRoutes)({ request, env, path, headers, store, secret, now: Date.now(), sessionUid });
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
      return json({ error: e.message, ...e.extra }, e.status ?? 400, headers);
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

/** Accounts: one object per user ('user:<id>'), one per passkey ('cred:<id>' to its user), one per email address
 * ('email:<address>' to its user), and 'server-secret'. */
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

/** Ask a Mufti: the questions, their threads, the muftis and the uploads, in SQLite (see qa.js). */
export class Desk extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.store = new DeskStore(ctx.storage.sql); }
  /** One of DeskStore's methods: { ok } or { err, status }, as errors lose their status on the way back. */
  run(name, args) {
    if (typeof this.store[name] !== 'function' || ['constructor', 'all', 'one', 'sql'].includes(name)) return { err: 'no such action', status: 400 };
    try { return { ok: this.store[name](...args) }; } catch (e) { return { err: e.message, status: e.status ?? 400 }; }
  }
}

/** The masjid network's directory: every masjid, its team, invites and reports, in SQLite (see masjid.js). */
export class MasjidDirectory extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.store = new DirectoryStore(ctx.storage.sql); }
  /** One of DirectoryStore's methods, all or nothing: { ok } or { err, status }. */
  run(name, args) {
    if (typeof this.store[name] !== 'function' || ['constructor', 'all', 'one', 'sql', 'roll', 'note'].includes(name)) return { err: 'no such action', status: 400 };
    try { return { ok: this.ctx.storage.transactionSync(() => this.store[name](...args)) }; } catch (e) { return { err: e.message, status: e.status ?? 400 }; }
  }
}

/** One masjid's followers: sends its notices to them in batches, from an alarm. */
export class Masjid extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.store = new FollowerStore(ctx.storage.sql); this.money = new BookStore(ctx.storage.sql); }
  /** One of the accounts' actions, all or nothing: { ok } or { err, status }. */
  book(name, args) {
    if (!BOOK_CALLS.includes(name)) return { err: 'no such action', status: 400 };
    try { return { ok: this.ctx.storage.transactionSync(() => this.money[name](...args)) }; } catch (e) { return { err: e.message, status: e.status ?? 400 }; }
  }
  follow(f, now) { try { this.store.follow(f, now); return { ok: true }; } catch (e) { return { err: e.message, status: e.status ?? 400 }; } }
  unfollow(endpoint) { this.store.unfollow(endpoint); }
  async notify(notice, now) { this.store.queue(notice, now); await this.ctx.storage.setAlarm(Date.now()); }
  async alarm() {
    const vapid = await this.env.PHONES.get(this.env.PHONES.idFromName('vapid-keys')).vapid();
    if (await this.store.step(sendTo(vapid, SUBJECT), Date.now())) await this.ctx.storage.setAlarm(Date.now() + 1000);
  }
}
