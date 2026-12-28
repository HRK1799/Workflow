// Manual end-to-end check of the masjid network against `wrangler dev` (not part of npm test): an R2 binding FILES, a
// fake Resend on 8798 (see email-e2e.mjs), ADMIN_EMAILS=admin@example.com, and a fake push service on 8797 that keeps
// what it is sent ({ path, body in base64 }), allowed with --var PUSH_TEST_HOST:localhost:8797.
const API = process.argv[2] || 'http://localhost:8799';
const OUTBOX = process.argv[3] || 'http://localhost:8798';
const PUSHED = process.argv[4] || 'http://localhost:8797';
const ORIGIN = 'http://localhost:5173';
const call = async (method, path, session, body, raw) => {
  const headers = { origin: ORIGIN, ...(session ? { authorization: `Bearer ${session}` } : {}), ...(raw ? { 'content-type': raw, 'x-file-name': 'board.png' } : body ? { 'content-type': 'application/json' } : {}) };
  const res = await fetch(API + path, { method, headers, body: raw ? body : body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  try { return { status: res.status, ...JSON.parse(t) }; } catch { return { status: res.status, text: t }; }
};
let failed = 0;
const ok = (label, cond, extra = '') => { if (!cond) failed += 1; console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}${extra ? `  (${extra})` : ''}`); };
const code = async (to) => (await (await fetch(OUTBOX)).json()).filter((x) => x.to[0] === to).at(-1)?.subject.match(/\d{6}/)?.[0];
async function account(email, name) {
  await call('POST', '/auth/email/signup', null, { name, email, password: 'pass1234x' });
  return (await call('POST', '/auth/email/verify', null, { email, code: await code(email) })).session;
}
const stamp = Date.now();
const admin = (await call('POST', '/auth/email/login', null, { email: 'admin@example.com', password: 'pass1234x' })).session || await account('admin@example.com', 'Admin');
const lead = await account(`lead${stamp}@example.com`, 'Imran Shaikh'), helper = await account(`helper${stamp}@example.com`, 'Yusuf'), other = await account(`other${stamp}@example.com`, 'Someone');

const times = { fajr: '06:15', dhuhr: '13:15', asr: '16:45', maghrib: { after: 5 }, isha: '20:00', jumuah: ['13:30'] };
const place = { lat: 18 + (stamp % 90000) / 100000, lng: 73.85 };
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const file = await call('POST', '/masjids/upload', lead, png, 'image/png');
ok('a proof photo is uploaded', file.status === 200, file.error);
const reg = { ...place, name: `Noor Masjid ${stamp}`, city: 'Testpur', pin: '411001', address: 'Lane 3', facilities: ['wudu'], managed: 'trust', times, proof: [file.key], agree: true,
  people: [{ name: 'Imran Shaikh', post: 'Secretary', phone: '+91 98765 43210' }, { name: 'Salim Khan', post: 'President', phone: '+91 98765 43211' }] };
ok('registering needs an account', (await call('POST', '/masjids', null, reg)).status === 401);
const made = await call('POST', '/masjids', lead, reg);
const id = made.masjid?.id;
ok('registered, waiting to be checked', made.masjid?.status === 'pending', made.error);
ok('the same place twice is refused', (await call('POST', '/masjids', other, { ...reg, proof: [] })).status === 409);
const c = (x) => Math.round(x * 10) / 10;
const area = `/masjids?area=${[c(place.lat) - 0.15, 73.6, c(place.lat) + 0.15, 74.1].map((x) => x.toFixed(2)).join()}`;
const listed = async () => (await call('GET', area)).masjids?.some((m) => m.id === id);
ok('not public before it is verified', (await call('GET', `/masjids/${id}`)).status === 404 && !(await listed()));
ok('others cannot see the applications or decide', (await call('GET', '/masjids/admin', lead)).status === 403 && (await call('POST', `/masjids/${id}/decide`, lead, { status: 'verified', checks: { called: true, board: true, people: true } })).status === 403);
const desk = await call('GET', '/masjids/admin?status=pending', admin);
const app = desk.masjids?.find((m) => m.id === id);
ok('the admin sees the application with phones and the proof', app?.people.length === 2 && (await fetch(app.proof[0].url, { headers: { origin: ORIGIN } })).status === 200, desk.error);
ok('verifying needs all three checks', (await call('POST', `/masjids/${id}/decide`, admin, { status: 'verified', checks: { called: true } })).status === 400);
ok('verified', (await call('POST', `/masjids/${id}/decide`, admin, { status: 'verified', checks: { called: true, board: true, people: true }, notes: 'secret note' })).masjid?.status === 'verified');
const pub = await call('GET', `/masjids/${id}`);
ok('public now, in the area and the search', pub.masjid?.name === reg.name && await listed() && (await call('GET', `/masjids/search?q=${stamp}`)).masjids.length === 1);
ok('no phone, note, person or file is public', !/98765|secret note|Imran|Salim|masjid\/|applicant/.test(JSON.stringify(pub)));

// The team.
const inv = await call('POST', `/masjids/${id}/invites`, lead, { role: 'helper', name: 'Yusuf' });
ok('the lead invites the muezzin', /^[a-z0-9]{16,64}$/.test(inv.token), inv.error);
ok('the invite works once', (await call('POST', '/masjids/join', helper, { token: inv.token })).role === 'helper' && (await call('POST', '/masjids/join', other, { token: inv.token })).status === 410);
ok('the muezzin cannot invite or change details', (await call('POST', `/masjids/${id}/invites`, helper, { role: 'helper' })).status === 403 && (await call('PUT', `/masjids/${id}/details`, helper, { about: 'x' })).status === 403);
ok('someone else cannot change the times', (await call('PUT', `/masjids/${id}/times`, other, { times })).status === 403);
ok('the last lead cannot leave', await call('GET', `/masjids/${id}/team`, lead).then((t) => call('DELETE', `/masjids/${id}/members/${t.me}`, lead)).then((r) => r.status === 409));

// Followers.
const b64u = (b) => Buffer.from(b).toString('base64url');
async function phone(path) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pubKey = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, pubKey, auth, sub: { endpoint: `${PUSHED}/${path}`, keys: { p256dh: b64u(pubKey), auth: b64u(auth) } } };
}
const enc = new TextEncoder();
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
async function read(p, body) {
  const salt = body.slice(0, 16), as = body.slice(21, 21 + body[20]), cipher = body.slice(21 + body[20]);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, p.kp.privateKey, 256));
  const ikm = await hkdf(p.auth, shared, new Uint8Array([...enc.encode('WebPush: info\0'), ...p.pubKey, ...as]), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, key, cipher));
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
}
const got = async (path, n) => { for (let i = 0; i < 40; i += 1) { const l = (await (await fetch(PUSHED)).json()).filter((x) => x.path === `/${path}`); if (l.length >= n) return l; await new Promise((r) => setTimeout(r, 250)); } return []; };
const p1 = await phone(`en${stamp}`), p2 = await phone(`ur${stamp}`), p3 = await phone(`off${stamp}`);
ok('following needs no account', (await call('POST', `/masjids/${id}/follow`, null, { subscription: p1.sub, lang: 'en' })).ok === true);
await call('POST', `/masjids/${id}/follow`, null, { subscription: p2.sub, lang: 'ur' });
await call('POST', `/masjids/${id}/follow`, null, { subscription: p3.sub, lang: 'en' });
await call('POST', `/masjids/${id}/unfollow`, null, { endpoint: p3.sub.endpoint });
ok('an address that is no push service is refused', (await call('POST', `/masjids/${id}/follow`, null, { subscription: { ...p1.sub, endpoint: 'https://example.com/x' } })).status === 400);
const same = await call('PUT', `/masjids/${id}/times`, helper, { times });
ok('saving the same times tells nobody', same.told === false);
const ch = await call('PUT', `/masjids/${id}/times`, helper, { times: { ...times, asr: '17:00' } });
ok('the muezzin changes Asr; followers are told', ch.told === true && ch.masjid.times.asr === '17:00' && ch.masjid.confirmedRole === 'helper', ch.error);
const [m1] = await got(`en${stamp}`, 1), [m2] = await got(`ur${stamp}`, 1);
const n1 = m1 && await read(p1, new Uint8Array(Buffer.from(m1.body, 'base64'))), n2 = m2 && await read(p2, new Uint8Array(Buffer.from(m2.body, 'base64')));
ok('the notice says only what changed', n1?.kind === 'masjid' && n1.id === id && /Asr 5:00 PM/.test(n1.body) && !/Fajr/.test(n1.body), n1?.body);
ok('and in Urdu for the one who chose it', /عصر/.test(n2?.body ?? ''), n2?.body);
ok('who stopped following is not told', !(await (await fetch(PUSHED)).json()).some((x) => x.path === `/off${stamp}`));
const day = new Date(Date.now() + 5 * 86400000 + 5.5 * 3600000).toISOString().slice(0, 10);
const plan = await call('PUT', `/masjids/${id}/times`, lead, { times: { ...times, asr: '17:00', isha: '20:15' }, from: day });
ok('a change planned for a later day', plan.masjid?.next?.from === day && plan.masjid.times.isha === '20:00', plan.error);
ok('and cancelled', (await call('DELETE', `/masjids/${id}/next`, lead)).masjid?.next === null);
ok('confirmed', (await call('POST', `/masjids/${id}/confirm`, helper)).masjid?.confirmedAt > stamp);

// The accounts.
const lead2 = await account(`second${stamp}@example.com`, 'Salim Khan');
await call('POST', '/masjids/join', lead2, { token: (await call('POST', `/masjids/${id}/invites`, lead, { role: 'lead', name: 'Salim' })).token });
const ist = (d = 0) => new Date(Date.now() + 5.5 * 3600000 - d * 86400000).toISOString().slice(0, 10), today = ist();
const book = (who) => call('GET', `/masjids/${id}/book`, who), act = (who, n, b) => call('POST', `/masjids/${id}/entries/${n}`, who, b), enter = (who, b) => call('POST', `/masjids/${id}/entries`, who, { how: 'cash', date: today, fund: 'general', ...b });
ok('no accounts are public before they start', (await call('GET', `/masjids/${id}/accounts`)).accounts === null);
ok('only a lead starts the accounts', (await call('POST', `/masjids/${id}/book`, helper, { start: today.slice(0, 7) })).status === 403);
const set = await call('POST', `/masjids/${id}/book`, lead, { start: today.slice(0, 7), billLimit: '2000', opening: { general: { cash: '1000', bank: '5000' } } });
ok('a lead starts them', set.status === 200, set.error);
const opened = (await book(lead2)).waiting;
ok('who entered cannot approve; the app\'s admin and strangers cannot either', (await act(lead, opened[0].id, { do: 'approve' })).status === 403 && (await act(admin, opened[0].id, { do: 'approve' })).status === 403 && (await act(other, opened[0].id, { do: 'approve' })).status === 403);
for (const e of opened) await act(lead2, e.id, { do: 'approve' });
const fri = await enter(helper, { kind: 'in', cat: 'friday', amount: '4,500', counted: ['Yusuf', 'Bilal'] });
ok('the muezzin enters a collection but cannot approve', fri.status === 200 && (await act(helper, fri.id, { do: 'approve' })).status === 403, fri.error);
ok('approved by a lead', (await act(lead, fri.id, { do: 'approve' })).status === 200);
ok('a large bill needs its photo', /photo/.test((await enter(helper, { kind: 'out', cat: 'repairs', amount: '2500' })).error));
ok('a stranger cannot add a bill or read the book', (await call('POST', `/masjids/${id}/bills`, other, png, 'image/png')).status === 403 && (await book(other)).status === 403);
const bill = await call('POST', `/masjids/${id}/bills`, helper, png, 'image/png');
const rep = await enter(helper, { kind: 'out', cat: 'repairs', amount: '2500', bills: [bill.key], note: 'Rashid plumber' });
await act(lead2, rep.id, { do: 'approve' });
const bv = await book(lead), shown = bv.entries.find((e) => e.id === rep.id);
ok('the team opens the bill', (await fetch(shown.bills[0].url, { headers: { origin: ORIGIN } })).status === 200 && shown.name === 'Yusuf' && shown.byName === 'Salim Khan', bill.error);
const acc = await call('GET', `/masjids/${id}/accounts`), am = acc.accounts?.months[0].funds.general;
ok('the public sees totals', am?.start === 600000 && am.in.friday === 450000 && am.out.repairs === 250000 && am.end === 800000);
ok('and no name, note, bill or balance by bank', !/Rashid|Yusuf|Salim|Bilal|bill|bank|uid/.test(JSON.stringify(acc)));
const fixIt = await act(helper, rep.id, { do: 'correct', reason: 'Wrong amount' }); await act(lead, fixIt.id, { do: 'approve' });
ok('a correction cancels it and both stay', (await call('GET', `/masjids/${id}/accounts`)).accounts.months[0].funds.general.end === 1050000 && (await book(lead)).entries.filter((e) => [rep.id, fixIt.id].includes(e.id)).length === 2);
ok('this month cannot be closed yet', (await call('POST', `/masjids/${id}/close`, lead, { month: today.slice(0, 7), cash: '1', bank: '1' })).status === 409);
ok('only leads take the yearly file', (await call('GET', `/masjids/${id}/export?from=2026-04-01&to=2027-12-31`, helper)).status === 403 && (await call('GET', `/masjids/${id}/export?from=2026-04-01&to=2027-12-31`, lead)).entries?.length === 5);
const bk = await call('POST', '/admin/backups', admin);
ok('the backup includes the accounts', bk.status === 200, bk.error);
const zipped = await fetch(`${API}/admin/backups/file?name=${(await call('GET', '/admin/backups', admin)).backups?.[0]?.name}`, { headers: { origin: ORIGIN, authorization: `Bearer ${admin}` } });
const saved = JSON.parse(await new Response(zipped.body.pipeThrough(new DecompressionStream('gzip'))).text());
ok('with every entry of this masjid', saved.books?.[id]?.entry.length === 5);

// Reports, pausing, deleting the account.
ok('a report needs an account, then reaches the lead', (await call('POST', `/masjids/${id}/report`, null, { about: 'times' })).status === 401 && (await call('POST', `/masjids/${id}/report`, other, { about: 'times', text: 'Isha is 8:15' })).ok && (await call('GET', `/masjids/${id}/team`, lead)).reports?.[0]?.text === 'Isha is 8:15');
ok('paused: gone from the public, the lead sees why', (await call('POST', `/masjids/${id}/decide`, admin, { status: 'suspended', reason: 'Committee changed' })).masjid?.status === 'suspended' && (await call('GET', `/masjids/${id}`)).status === 404 && (await call('GET', '/masjids/mine', lead)).masjids?.[0].reason === 'Committee changed');
ok('no changes while paused', (await call('PUT', `/masjids/${id}/times`, helper, { times })).status === 409);
await call('DELETE', '/me', helper);
ok('a deleted account leaves the team', (await call('GET', `/masjids/${id}/team`, lead)).members?.length === 2);
ok('and its name leaves the accounts, which stay', await book(lead).then((v) => v.entries.length === 5 && !JSON.stringify(v.entries.map((e) => [e.name, e.byName])).includes('Yusuf')));
const limited = `limited${stamp}@example.com`, second = await account(limited, 'Limited Admin');
ok('an admin with chosen areas cannot see applications', (await call('POST', '/admin/staff', admin, { email: limited, role: 'admin', perms: ['questions'] })).status === 200 && (await call('GET', '/masjids/admin', second)).status === 403);
const log = (await call('GET', '/admin/history?kind=admin', admin)).entries?.filter((e) => e.target === id).map((e) => e.action);
ok('the decisions are in the history log', log?.join() === 'masjid.suspended,masjid.verified', log?.join());
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exitCode = failed ? 1 : 0;
