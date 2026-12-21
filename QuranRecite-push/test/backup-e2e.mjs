// Manual end-to-end check of the admin's users list and the backups, against `wrangler dev --test-scheduled` with an
// R2 binding, a fake Resend (see email-e2e.mjs) and ADMIN_EMAILS=admin@example.com.
import { gunzipSync } from 'node:zlib';
const API = process.argv[2] || 'http://localhost:8799';
const OUTBOX = process.argv[3] || 'http://localhost:8798';
const ORIGIN = 'http://localhost:5173';
const call = async (path, { method = 'POST', body, session } = {}) => {
  const res = await fetch(API + path, { method, headers: { origin: ORIGIN, ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: `Bearer ${session}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  try { return { status: res.status, ...JSON.parse(t) }; } catch { return { status: res.status, text: t }; }
};
const code = async (to) => (await (await fetch(OUTBOX)).json()).filter((x) => x.to[0] === to).at(-1)?.subject.match(/\d{6}/)?.[0];
const ok = (label, cond, extra = '') => console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}${extra ? `  (${extra})` : ''}`);
async function account(email, name) {
  await call('/auth/email/signup', { body: { name, email, password: 'pass1234x' } });
  return (await call('/auth/email/verify', { body: { email, code: await code(email) } })).session;
}
const stamp = Date.now();
const admin = (await call('/auth/email/login', { body: { email: 'admin@example.com', password: 'pass1234x' } })).session || await account('admin@example.com', 'Admin');
const email = `zainab${stamp}@example.com`;
const user = await account(email, 'Zainab Ahmed');
const me = await call('/me', { method: 'GET', session: user });
await call('/me', { method: 'PUT', session: user, body: { bloodGroup: 'B+', phone: '+92 300 1112222' } });
const q = (await call('/qa/questions', { session: user, body: { text: 'A question to keep safe', madhhab: 'hanafi', lang: 'en' } })).question;

// The list.
const list = await call(`/admin/users?q=${encodeURIComponent('zainab')}`, { method: 'GET', session: admin });
ok('admin finds the user by name', list.total === 1 && list.users[0].name === 'Zainab Ahmed' && list.users[0].kind === 'email', JSON.stringify(list.users?.[0] ?? list.error));
ok('counts: users, active this week', list.stats.users >= 2 && list.stats.activeWeek >= 2);
ok('a user cannot see the list', (await call('/admin/users', { method: 'GET', session: user })).status === 403);

// Their data, as they would ask for it.
const exp = await call(`/admin/users/${me.id}`, { method: 'GET', session: admin });
ok('export: profile, question, no password hash', exp.account?.bloodGroup === undefined && exp.account?.profile?.bloodGroup === 'B+' && exp.questions?.length === 1 && !JSON.stringify(exp).includes('"pw"') && exp.account.hasPassword === true, exp.error);

// Disabling.
ok('admin cannot disable themself', (await call(`/admin/users/${(await call('/me', { method: 'GET', session: admin })).id}/disable`, { session: admin, body: { disabled: true } })).status === 400);
ok('disabled', (await call(`/admin/users/${me.id}/disable`, { session: admin, body: { disabled: true } })).user?.disabled === true);
ok('a disabled account is refused at once', (await call('/me', { method: 'GET', session: user })).status === 403 && (await call('/qa/mine', { method: 'GET', session: user })).status === 403);
ok('and cannot sign in', (await call('/auth/email/login', { body: { email, password: 'pass1234x' } })).status === 403);
await call(`/admin/users/${me.id}/disable`, { session: admin, body: { disabled: false } });
ok('enabled again', (await call('/me', { method: 'GET', session: user })).status === 200);

// The nightly backup (the cron), then the admin's list of backups.
const cron = await fetch(`${API}/__scheduled?cron=${encodeURIComponent('17 21 * * *')}`);
ok('the nightly job runs', cron.status === 200);
await new Promise((r) => setTimeout(r, 1500));
const bk = await call('/admin/backups', { method: 'GET', session: admin });
ok('a backup is listed, with the last outcome', bk.r2 && bk.backups.length >= 1 && bk.last?.ok === true, JSON.stringify(bk.last));
const now = await call('/admin/backups', { session: admin });
ok('back up now', now.ok === true && now.accounts >= 2, now.error);
const file = await fetch(`${API}/admin/backups/file?name=${bk.backups[0].name}`, { headers: { origin: ORIGIN, authorization: `Bearer ${admin}` } });
const content = JSON.parse(gunzipSync(Buffer.from(await file.arrayBuffer())).toString());
ok('the file downloads and holds accounts and questions', content.version === 1 && content.accounts.some((a) => a.uid === me.id) && content.desk.q.some((x) => x.id === q.id));
ok('a user cannot download it', (await fetch(`${API}/admin/backups/file?name=${bk.backups[0].name}`, { headers: { origin: ORIGIN, authorization: `Bearer ${user}` } })).status === 403);

// Something lost: the question is deleted, then the whole account. A restore puts them back.
await call(`/qa/questions/${q.id}`, { method: 'DELETE', session: user });
await call('/me', { method: 'DELETE', session: user });
ok('gone', (await call('/auth/email/login', { body: { email, password: 'pass1234x' } })).status === 401);
ok('restore needs RESTORE typed', (await call('/admin/backups/restore', { session: admin, body: { name: bk.backups[0].name } })).status === 400);
const rs = await call('/admin/backups/restore', { session: admin, body: { name: bk.backups[0].name, confirm: 'RESTORE' } });
ok('restored', rs.restored?.accounts >= 1 && rs.restored.q >= 1, JSON.stringify(rs.restored ?? rs.error));
const back = await call('/auth/email/login', { body: { email, password: 'pass1234x' } });
ok('the account signs in again, with its profile', back.status === 200 && back.profile.bloodGroup === 'B+');
ok('and its question is back', (await call('/qa/mine', { method: 'GET', session: back.session })).questions.some((x) => x.id === q.id));
const again = await call('/admin/backups/restore', { session: admin, body: { name: bk.backups[0].name, confirm: 'RESTORE' } });
ok('a second restore changes nothing', again.restored?.accounts === 0 && again.restored.q === 0);
