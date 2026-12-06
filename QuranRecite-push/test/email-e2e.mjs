// Manual end-to-end check of email accounts against `wrangler dev` (not part of npm test), with a fake Resend that
// keeps the emails: wrangler dev --var RESEND_API_KEY:test --var EMAIL_FROM:test --var RESEND_API_URL:<outbox>/emails
const API = process.argv[2] || 'http://localhost:8799';
const OUTBOX = process.argv[3] || 'http://localhost:8798';
const ORIGIN = 'http://localhost:5173';
const call = async (path, { method = 'POST', body, session } = {}) => {
  const res = await fetch(API + path, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', ...(session ? { authorization: `Bearer ${session}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, ...(await res.json()) };
};
const lastCode = async (to) => { const m = (await (await fetch(OUTBOX)).json()).filter((x) => x.to[0] === to).at(-1); return m?.subject.match(/\d{6}/)[0]; };
const email = `test${Date.now()}@example.com`;
const show = (label, r) => console.log(label.padEnd(34), r.status, r.error || (r.session ? 'session' : '') , r.needsVerify ? 'needsVerify' : '', r.profile ? JSON.stringify({ email: r.profile.email, v: r.profile.emailVerified, pw: r.profile.hasPassword }) : '');

show('weak password refused', await call('/auth/email/signup', { body: { name: 'Haroon', email, password: 'short' } }));
show('sign up', await call('/auth/email/signup', { body: { name: 'Haroon', email, password: 'quran2026' } }));
const code1 = await lastCode(email);
console.log('email sent with code', code1);
show('sign in before verifying', await call('/auth/email/login', { body: { email, password: 'quran2026' } }));
show('wrong code', await call('/auth/email/verify', { body: { email, code: code1 === '000000' ? '111111' : '000000' } }));
show('resend too soon', await call('/auth/email/resend', { body: { email } }));
const v = await call('/auth/email/verify', { body: { email, code: code1 } });
show('verify', v);
show('code used twice', await call('/auth/email/verify', { body: { email, code: code1 } }));
show('sign up again, same email', await call('/auth/email/signup', { body: { name: 'X', email, password: 'quran2026' } }));
show('wrong password', await call('/auth/email/login', { body: { email, password: 'quran2027' } }));
show('sign in (any case)', await call('/auth/email/login', { body: { email: email.toUpperCase(), password: 'quran2026' } }));
const put = await call('/me', { method: 'PUT', session: v.session, body: { phone: '+92 300 1234567', bloodGroup: 'O+', dob: '1995-04-12', gender: 'male', place: 'Karachi, Pakistan', medical: 'Allergic to penicillin', emergency: { name: 'Ali', relation: 'Brother', phone: '+92 321 7654321' }, card: { name: true, bloodGroup: true, emergency: true, medical: true, hack: true } } });
console.log('profile saved'.padEnd(34), put.status, JSON.stringify(put.profile));
show('bad blood group', await call('/me', { method: 'PUT', session: v.session, body: { bloodGroup: 'Z+' } }));
show('bad phone', await call('/me', { method: 'PUT', session: v.session, body: { phone: 'call me' } }));
show('future birthday', await call('/me', { method: 'PUT', session: v.session, body: { dob: '2999-01-01' } }));
show('forgot password', await call('/auth/password/forgot', { body: { email } }));
show('forgot, unknown email (same)', await call('/auth/password/forgot', { body: { email: 'nobody@example.com' } }));
const code2 = await lastCode(email);
show('reset with new password', await call('/auth/password/reset', { body: { email, code: code2, password: 'newpass99' } }));
show('old password now refused', await call('/auth/email/login', { body: { email, password: 'quran2026' } }));
const s = await call('/auth/email/login', { body: { email, password: 'newpass99' } });
show('new password works', s);
show('change password, wrong current', await call('/me/password', { session: s.session, body: { current: 'nope', password: 'third333' } }));
show('change password', await call('/me/password', { session: s.session, body: { current: 'newpass99', password: 'third333' } }));
for (let i = 0; i < 10; i += 1) await call('/auth/email/login', { body: { email, password: 'guess' + i } });
show('locked after 10 wrong tries', await call('/auth/email/login', { body: { email, password: 'third333' } }));
show('delete', await call('/me', { method: 'DELETE', session: s.session }));
show('sign up again after delete', await call('/auth/email/signup', { body: { name: 'Haroon', email, password: 'quran2026' } }));
