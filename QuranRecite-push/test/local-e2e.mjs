// Manual end-to-end check against `wrangler dev` (not part of npm test): sign-up, sign-in, profile, sync, delete.
import { authenticator } from './authenticator.mjs';
const API = process.argv[2] || 'http://localhost:8799';
const ORIGIN = 'http://localhost:5173';
const call = async (path, { method = 'GET', body, session } = {}) => {
  const res = await fetch(API + path, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', ...(session ? { authorization: `Bearer ${session}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, ...(await res.json()) };
};
const a = await authenticator(ORIGIN, 'localhost');
const ro = await call('/auth/register/options', { method: 'POST', body: { name: 'Test User' } });
console.log('register options: rp', ro.options.rp.id, '| resident key', ro.options.authenticatorSelection.residentKey);
const rv = await call('/auth/register/verify', { method: 'POST', body: { token: ro.token, credential: await a.create(ro.options.challenge) } });
console.log('registered:', rv.status, rv.profile?.name, '| session', Boolean(rv.session));
const lo = await call('/auth/login/options', { method: 'POST', body: {} });
const lv = await call('/auth/login/verify', { method: 'POST', body: { token: lo.token, credential: await a.get(lo.options.challenge) } });
console.log('signed in:', lv.status, lv.profile?.name);
const replay = await call('/auth/login/verify', { method: 'POST', body: { token: lo.token, credential: await a.get('not-the-challenge') } });
console.log('wrong challenge refused:', replay.status, replay.error);
const put = await call('/me', { method: 'PUT', session: lv.session, body: { name: 'Haroon', goals: { dailyAyat: 5, memorise: 'Juz Amma', reciter: 'Husary_128kbps' }, location: { lat: 24.86071, lng: 67.00111, method: 'Karachi', asr: 2 } } });
console.log('profile saved:', put.status, put.profile.name, JSON.stringify(put.profile.goals), JSON.stringify(put.profile.location));
const bad = await call('/me', { method: 'PUT', session: lv.session, body: { photo: 'javascript:alert(1)' } });
console.log('bad photo refused:', bad.status, bad.error);
const s1 = await call('/sync', { method: 'PUT', session: lv.session, body: { data: { bookmarks: [{ surah: 112, ayah: 1, at: 1 }] } } });
const s2 = await call('/sync', { session: lv.session });
console.log('sync round trip:', s1.status, JSON.stringify(s2.data));
const forged = await call('/me', { session: lv.session.slice(0, -2) + 'AA' });
console.log('forged session refused:', forged.status, forged.error);
// Premium through a signed Lemon Squeezy webhook (wrangler dev --var LEMONSQUEEZY_WEBHOOK_SECRET:e2e-secret).
const { createHmac } = await import('node:crypto');
const hook = async (body, secret = 'e2e-secret') => (await fetch(`${API}/billing/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': createHmac('sha256', secret).update(body).digest('hex') }, body })).status;
const me0 = await call('/me', { session: lv.session });
const subEvent = JSON.stringify({ meta: { event_name: 'subscription_created', custom_data: { user_id: me0.id } }, data: { type: 'subscriptions', id: '1', attributes: { store_id: 1, status: 'active', variant_name: 'Monthly', renews_at: '2099-01-01T00:00:00Z', ends_at: null, updated_at: new Date().toISOString(), urls: { customer_portal: 'https://example.lemonsqueezy.com/billing' }, test_mode: true } } });
console.log('forged webhook refused:', await hook(subEvent, 'wrong'), '| premium still', (await call('/me', { session: lv.session })).premium.active);
console.log('signed webhook:', await hook(subEvent), '| premium now', JSON.stringify((await call('/me', { session: lv.session })).premium));
const del = await call('/me', { method: 'DELETE', session: lv.session });
const after = await call('/me', { session: lv.session });
const lo2 = await call('/auth/login/options', { method: 'POST', body: {} });
const relogin = await call('/auth/login/verify', { method: 'POST', body: { token: lo2.token, credential: await a.get(lo2.options.challenge) } });
console.log('deleted:', del.status, del.deleted, '| profile after:', after.status, '| sign-in after:', relogin.status, relogin.error);
