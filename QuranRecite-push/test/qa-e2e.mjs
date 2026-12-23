// Manual end-to-end check of Ask a Mufti against `wrangler dev` (not part of npm test): an R2 binding FILES, a fake
// Resend (see email-e2e.mjs) and ADMIN_EMAILS=admin@example.com.
const API = process.argv[2] || 'http://localhost:8799';
const OUTBOX = process.argv[3] || 'http://localhost:8798';
const ORIGIN = 'http://localhost:5173';
const call = async (path, { method = 'POST', body, session, raw, type, name } = {}) => {
  const headers = { origin: ORIGIN, ...(session ? { authorization: `Bearer ${session}` } : {}) };
  if (raw) { headers['content-type'] = type; headers['x-file-name'] = encodeURIComponent(name); } else if (body) headers['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const t = await res.text();
  try { return { status: res.status, ...JSON.parse(t) }; } catch { return { status: res.status, text: t }; }
};
const code = async (to) => (await (await fetch(OUTBOX)).json()).filter((x) => x.to[0] === to).at(-1)?.subject.match(/\d{6}/)?.[0];
const mails = async (to) => (await (await fetch(OUTBOX)).json()).filter((x) => x.to[0] === to).map((m) => m.subject);
const ok = (label, cond, extra = '') => console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}${extra ? `  (${extra})` : ''}`);
const stamp = Date.now();
async function account(email, name) {
  await call('/auth/email/signup', { body: { name, email, password: 'pass1234x' } });
  return (await call('/auth/email/verify', { body: { email, code: await code(email) } })).session;
}

const admin = await account('admin@example.com', 'Admin').catch(() => null)
  || (await call('/auth/email/login', { body: { email: 'admin@example.com', password: 'pass1234x' } })).session;
const askerEmail = `asker${stamp}@example.com`, muftiEmail = `mufti${stamp}@example.com`;
const asker = await account(askerEmail, 'Haroon');
ok('admin is admin', (await call('/qa/me', { method: 'GET', session: admin })).admin === true);
ok('asker is not admin', (await call('/qa/me', { method: 'GET', session: asker })).admin === false);
ok('asker cannot list muftis as admin', (await call('/admin/muftis', { method: 'GET', session: asker })).status === 403);

// The admin adds a mufti.
const made = await call('/admin/muftis', { session: admin, body: { email: muftiEmail, name: 'Mufti Abdullah', title: 'Mufti', qualification: 'Takhassus fil Ifta', institution: 'Darul Uloom Karachi', madhhab: 'hanafi', languages: ['ur', 'en'], verification: { identity: true, certificate: true, notes: 'Saw the ifta certificate' } } });
ok('admin creates a mufti with a first password', made.status === 200 && /^[a-z]+-[a-z]+-\d{4}$/.test(made.password), made.error);
ok('the same email twice is refused', (await call('/admin/muftis', { session: admin, body: { email: muftiEmail, name: 'X', languages: ['en'] } })).status === 409);
const pub = await call('/qa/muftis', { method: 'GET' });
const pm = pub.muftis.find((m) => m.name === 'Mufti Abdullah');
ok('public list shows the mufti, verified, without notes or email', pm && pm.verified.join() === 'identity,certificate' && !pm.verification && !pm.email && pub.files === true);

// The mufti signs in with that password, must change it.
let ms = (await call('/auth/email/login', { body: { email: muftiEmail, password: made.password } })).session;
let mme = await call('/qa/me', { method: 'GET', session: ms });
ok('mufti signs in; must change the password', mme.mustChange === true && mme.mufti?.name === 'Mufti Abdullah');
await call('/me/password', { session: ms, body: { current: made.password, password: 'ilm12345' } });
ok('after changing it, no longer asked', (await call('/qa/me', { method: 'GET', session: ms })).mustChange === false);

// The asker uploads a photo and a voice note, and asks.
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const up1 = await call('/qa/upload', { session: asker, raw: png, type: 'image/png', name: 'دلیل.png' });
const up2 = await call('/qa/upload', { session: asker, raw: new Uint8Array(2000).fill(7), type: 'audio/webm;codecs=opus', name: 'question.webm' });
ok('uploads accepted', up1.key && up2.key && up2.kind === 'audio', `${up1.error || ''} ${up2.error || ''}`);
ok('an html file is refused', (await call('/qa/upload', { session: asker, raw: new Uint8Array(10), type: 'text/html', name: 'x.html' })).status === 400);
ok('11 MB is refused', (await call('/qa/upload', { session: asker, raw: new Uint8Array(11 * 1024 * 1024), type: 'image/png', name: 'big.png' })).status === 413);
const q = (await call('/qa/questions', { session: asker, body: { text: 'Is zakat due on gold jewellery worn every day?', madhhab: 'hanafi', lang: 'ur', share: true, audio: up2.key, files: [up1.key] } })).question;
ok('asked', q?.status === 'open', q?.id);
const other = await account(`other${stamp}@example.com`, 'Other');
ok('another user cannot open it', (await call(`/qa/questions/${q.id}`, { method: 'GET', session: other })).status === 403);
ok('another user cannot reuse the file', (await call('/qa/questions', { session: other, body: { text: 'x', files: [up1.key] } })).status === 400);

// The mufti sees it, takes it, answers with text and a voice note and a PDF.
const inbox = await call('/qa/inbox', { method: 'GET', session: ms });
ok('mufti sees it in open questions', inbox.open.some((x) => x.id === q.id));
const view = await call(`/qa/questions/${q.id}`, { method: 'GET', session: ms });
ok('mufti reads the question with its voice note and photo links', view.messages[0].audio?.url && view.messages[0].files[0]?.url && view.question.askerName === 'Haroon');
const fileRes = await fetch(view.messages[0].files[0].url, { headers: { origin: ORIGIN } });
ok('the photo link opens the photo', fileRes.status === 200 && fileRes.headers.get('content-type') === 'image/png' && (await fileRes.arrayBuffer()).byteLength === png.length);
ok('a broken link does not', (await fetch(`${API}/qa/file?t=nope`, { headers: { origin: ORIGIN } })).status === 404);
ok('answering before taking is refused', (await call(`/qa/questions/${q.id}/reply`, { session: ms, body: { text: 'x' } })).status === 409);
ok('taken', (await call(`/qa/questions/${q.id}/take`, { session: ms })).question?.status === 'taken');
const ans1 = await call('/qa/upload', { session: ms, raw: new Uint8Array(3000).fill(3), type: 'audio/mp4', name: 'answer.m4a' });
const ans2 = await call('/qa/upload', { session: ms, raw: new TextEncoder().encode('%PDF-1.4 fatwa'), type: 'application/pdf', name: 'fatwa.pdf' });
const answered = await call(`/qa/questions/${q.id}/reply`, { session: ms, body: { text: 'Yes, in the Hanafi school zakat is due on gold jewellery…', audio: ans1.key, files: [ans2.key] } });
ok('answered', answered.question?.status === 'answered', answered.error);
ok('the asker is told by email (no words of it)', (await mails(askerEmail)).some((s) => /answered/.test(s)));

// The asker reads it, asks a follow-up; it shows in the public list without name or files.
const mine = await call('/qa/mine', { method: 'GET', session: asker });
ok('asker sees "new answer"', mine.questions.find((x) => x.id === q.id)?.unread === true);
const read = await call(`/qa/questions/${q.id}`, { method: 'GET', session: asker });
ok('asker reads the answer with its voice note and PDF', read.messages[1]?.mufti?.name === 'Mufti Abdullah' && read.messages[1].audio?.url && read.messages[1].files[0]?.name === 'fatwa.pdf' && !read.question.askerName);
ok('then it is read', (await call('/qa/mine', { method: 'GET', session: asker })).questions.find((x) => x.id === q.id)?.unread === false);
ok('follow-up goes back to the same mufti', (await call(`/qa/questions/${q.id}/reply`, { session: asker, body: { text: 'And on silver?' } })).question?.status === 'taken');
const shared = await call('/qa/shared', { method: 'GET' });
const sq = shared.questions.find((x) => x.id === q.id);
ok('shared: words only, no names, no files', sq && sq.mufti?.name === 'Mufti Abdullah' && !JSON.stringify(sq).includes('Haroon') && !JSON.stringify(sq).includes('url'));

// The admin: all questions, assign, deactivate the mufti.
ok('admin sees all questions', (await call('/admin/questions', { method: 'GET', session: admin })).questions.some((x) => x.id === q.id));
const q2 = (await call('/qa/questions', { session: asker, body: { text: 'Second question', madhhab: 'shafii', lang: 'en' } })).question;
ok('a Shafi\'i question is not in the Hanafi mufti\'s open list', !(await call('/qa/inbox', { method: 'GET', session: ms })).open.some((x) => x.id === q2.id));
ok('admin assigns it to him anyway', (await call(`/qa/questions/${q2.id}/assign`, { session: admin, body: { mufti: made.mufti.uid } })).question?.mufti === made.mufti.uid);
ok('now in his questions', (await call('/qa/inbox', { method: 'GET', session: ms })).mine.some((x) => x.id === q2.id));
const reset = await call(`/admin/muftis/${made.mufti.uid}/password`, { session: admin });
ok('admin gives a new first password', /^[a-z]+-[a-z]+-\d{4}$/.test(reset.password || ''));
await call(`/admin/muftis/${made.mufti.uid}`, { method: 'PUT', session: admin, body: { active: false } });
ok('an inactive mufti is off the public list and cannot answer', !(await call('/qa/muftis', { method: 'GET' })).muftis.some((m) => m.uid === made.mufti.uid)
  && (await call('/qa/inbox', { method: 'GET', session: ms })).status === 403);
ok('asking more than 5 a day is refused', await (async () => { let r; for (let i = 0; i < 5; i += 1) r = await call('/qa/questions', { session: asker, body: { text: `q${i}` } }); return r.status === 429; })());

// Deleting the account takes the questions and files.
ok('account deleted', (await call('/me', { method: 'DELETE', session: asker })).deleted === true);
ok('its file links no longer open', (await fetch(view.messages[0].files[0].url, { headers: { origin: ORIGIN } })).status === 404);
ok('its question is gone', (await call(`/qa/questions/${q.id}`, { method: 'GET', session: admin })).status === 404);
