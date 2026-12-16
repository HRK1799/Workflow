// The Mufti desk (mufti.html): muftis sign in with the email and password the admin gave them (choosing their own
// password first), take open questions of their school and languages, and answer in writing, by voice and with
// files. The admin (an account named in ADMIN_IDS or ADMIN_EMAILS on the server) adds and checks muftis, gives them a
// first password, and sees and assigns every question.
import { installIcons, icon } from './icons.js';
import { signedIn, signInEmail, signIn, signOut, changePassword, passkeysAvailable, accountsAvailable } from './account.js';
import { qa, MADHHABS, LANGS, CHECKS, madhhabName, langName, statusOf, when, renderThread, composer, saveFile, sizeText } from './qa.js';

installIcons();
const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const opt = (v, t) => Object.assign(document.createElement('option'), { value: v, textContent: t });
const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());

let me = null, tab = 'open', current = null, lastPassword = '', editing = null, muftiList = [];
const views = ['dSignIn', 'dChange', 'dNotMufti', 'dDesk'];
const showOnly = (id) => { for (const v of views) $(v).hidden = v !== id; $('dSignOut').hidden = id === 'dSignIn'; };

// ---- Signing in ----
$('dPasskeyOr').hidden = $('dPasskey').hidden = !passkeysAvailable();
$('dSignInForm').onsubmit = async (e) => {
  e.preventDefault();
  $('dSignInMsg').textContent = 'Signing in…';
  try { lastPassword = $('dPassword').value; await signInEmail($('dEmail').value.trim(), lastPassword); $('dPassword').value = ''; await start(); } catch (err) { $('dSignInMsg').textContent = `${cap(err.message)}.`; }
};
$('dPasskey').onclick = async () => {
  $('dSignInMsg').textContent = 'Choose your Quran Recite passkey…';
  try { await signIn(); await start(); } catch (err) { $('dSignInMsg').textContent = `${cap(err.message)}.`; }
};
$('dSignOut').onclick = () => { signOut(); me = null; $('dSignInMsg').textContent = ''; showOnly('dSignIn'); };
$('dChangeForm').onsubmit = async (e) => {
  e.preventDefault();
  if ($('dNew').value !== $('dNew2').value) { $('dChangeMsg').textContent = 'The two new passwords are not the same.'; return; }
  try { await changePassword($('dCurrent').value, $('dNew').value); lastPassword = ''; await start(); } catch (err) { $('dChangeMsg').textContent = `${cap(err.message)}.`; }
};
$('dCopyId').onclick = () => navigator.clipboard?.writeText($('dMyId').textContent).then(() => { $('dCopyId').textContent = 'Copied'; });

async function start() {
  if (!accountsAvailable()) { $('dMsg').textContent = 'Accounts are not set up on this site yet.'; return; }
  if (!signedIn()) { showOnly('dSignIn'); return; }
  try { me = await qa.me(); } catch (err) { if (!signedIn()) { showOnly('dSignIn'); return; } $('dMsg').textContent = `${cap(err.message)}.`; return; }
  if (me.mustChange) { $('dCurrent').value = lastPassword; showOnly('dChange'); return; }
  if (!me.mufti?.active && !me.admin) { $('dMyId').textContent = me.id; showOnly('dNotMufti'); return; }
  showOnly('dDesk');
  $('dHello').textContent = me.mufti ? `${me.mufti.title ? `${me.mufti.title} ` : ''}${me.mufti.name}` : me.name || 'Admin';
  $('dAvatar').textContent = ($('dHello').textContent.trim()[0] || 'A').toUpperCase();
  $('dRole').textContent = [me.admin ? 'Admin' : '', me.mufti?.active ? `${madhhabName(me.mufti.madhhab)} · ${me.mufti.languages.map(langName).join(', ')}` : ''].filter(Boolean).join(' · ');
  for (const b of document.querySelectorAll('[data-d]')) {
    const adminOnly = ['all', 'muftis', 'users', 'backups'].includes(b.dataset.d), muftiOnly = b.dataset.d === 'open' || b.dataset.d === 'mine';
    b.hidden = (adminOnly && !me.admin) || (muftiOnly && !me.mufti?.active);
  }
  if (!me.mufti?.active && (tab === 'open' || tab === 'mine')) tab = 'all';
  setTab(tab);
}

// ---- Lists ----
function setTab(t) {
  tab = t;
  for (const b of document.querySelectorAll('[data-d]')) b.setAttribute('aria-selected', String(b.dataset.d === t));
  for (const p of document.querySelectorAll('.desk-pane')) p.hidden = p.dataset.p !== (['muftis', 'users', 'backups'].includes(t) ? t : 'list');
  $('dFilterWrap').hidden = t !== 'all';
  current = null;
  $('dMsg').textContent = '';
  if (t === 'muftis') loadMuftis(); else if (t === 'users') loadUsers(true); else if (t === 'backups') loadBackups(); else loadList();
}
for (const b of document.querySelectorAll('[data-d]')) b.onclick = () => setTab(b.dataset.d);
$('dFilter').onchange = () => loadList();

function row(q, role) {
  const li = el('li');
  const b = el('button', 'ask-row');
  const st = statusOf(q, role === 'admin' ? 'mufti' : 'mufti');
  b.append(el('span', `ask-badge tone-${st.tone}`, role === 'admin' ? cap(q.status === 'taken' ? 'being answered' : q.status) : st.label), el('b', '', q.title),
    el('small', '', `${madhhabName(q.madhhab)} · ${langName(q.lang)} · asked ${when(q.created)}`));
  b.insertAdjacentHTML('beforeend', icon('right'));
  b.onclick = () => openQuestion(q.id);
  li.append(b);
  return li;
}
async function loadList() {
  $('dList').replaceChildren(el('li', 'note', 'Loading…'));
  $('dEmpty').hidden = true;
  try {
    let list;
    if (tab === 'all') list = (await qa.allQuestions($('dFilter').value)).questions;
    else {
      const r = await qa.inbox();
      list = tab === 'open' ? r.open : r.mine;
      const waiting = r.mine.filter((q) => q.status === 'taken' || q.muftiUnread).length;
      $('dOpenN').hidden = !r.open.length; $('dOpenN').textContent = String(r.open.length);
      $('dMineN').hidden = !waiting; $('dMineN').textContent = String(waiting);
    }
    $('dList').replaceChildren(...list.map((q) => row(q, tab === 'all' ? 'admin' : 'mufti')));
    $('dEmpty').hidden = list.length > 0;
    $('dEmpty').textContent = tab === 'open' ? 'No open questions for your school and languages right now.' : tab === 'mine' ? 'Questions you take appear here.' : 'No questions.';
  } catch (err) { $('dList').replaceChildren(); $('dMsg').textContent = `${cap(err.message)}.`; }
}

// ---- One question ----
const answer = composer($('dAnswer'), {
  placeholder: 'Write your answer. You can also record it, and attach documents (a written fatwa, references).',
  sendLabel: 'Send answer', required: 'Write your answer, or record it.', canAttach: () => Boolean(me?.files),
  onSend: async (m) => { const r = await qa.reply(current, m); showQuestion(r); $('dQMsg').textContent = '✓ Answer sent. The asker will see it in the app.'; },
});
function showQuestion(r) {
  const q = r.question;
  current = q.id;
  for (const p of document.querySelectorAll('.desk-pane')) p.hidden = p.dataset.p !== 'thread';
  $('dQTitle').textContent = q.title;
  $('dQMeta').textContent = `${madhhabName(q.madhhab)} · ${langName(q.lang)} · from ${q.askerName || 'a user'} · asked ${when(q.created)}`;
  const mineQ = q.mufti?.uid === me.id;
  const st = q.status === 'open' ? { label: 'Open: no mufti yet', tone: 'wait' } : q.status === 'closed' ? { label: 'Closed by the asker', tone: 'muted' }
    : { label: `${q.status === 'answered' ? 'Answered' : 'Being answered'} by ${mineQ ? 'you' : `${q.mufti?.title ? `${q.mufti.title} ` : ''}${q.mufti?.name || 'a mufti'}`}`, tone: q.status === 'answered' ? 'done' : 'busy' };
  $('dQStatus').className = `ask-status tone-${st.tone}`;
  $('dQStatus').textContent = st.label;
  renderThread($('dThread'), r, r.role === 'admin' ? 'admin' : 'mufti');
  $('dTake').hidden = !(me.mufti?.active && q.status === 'open');
  $('dRelease').hidden = !(mineQ && q.status === 'taken' && !q.answered);
  $('dAnswerWrap').hidden = !(mineQ && q.status !== 'closed');
  $('dAssignWrap').hidden = !(me.admin && q.status !== 'closed');
  if (me.admin) {
    $('dAssign').replaceChildren(...muftiList.filter((m) => m.active).map((m) => opt(m.uid, `${m.name} (${madhhabName(m.madhhab)}; ${m.languages.join(', ')})`)));
    if (q.mufti) $('dAssign').value = q.mufti.uid;
  }
  answer.render();
  $('dQMsg').textContent = '';
}
async function openQuestion(id) {
  $('dMsg').textContent = '';
  if (me.admin && !muftiList.length) { try { muftiList = (await qa.adminMuftis()).muftis; } catch { /* the list stays empty */ } }
  try { showQuestion(await qa.question(id)); window.scrollTo(0, 0); } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
}
$('dBack').onclick = () => setTab(tab);
$('dTake').onclick = async () => {
  try { showQuestion(await qa.take(current)); $('dQMsg').textContent = '✓ It is yours: no other mufti can answer it now.'; } catch (err) { $('dQMsg').textContent = `${cap(err.message)}.`; }
};
$('dRelease').onclick = async () => { try { await qa.release(current); setTab('open'); } catch (err) { $('dQMsg').textContent = `${cap(err.message)}.`; } };
$('dAssignBtn').onclick = async () => {
  try { await qa.assign(current, $('dAssign').value); showQuestion(await qa.question(current)); $('dQMsg').textContent = '✓ Assigned.'; } catch (err) { $('dQMsg').textContent = `${cap(err.message)}.`; }
};

// ---- Admin: the muftis ----
$('mMadhhab').replaceChildren(...MADHHABS.map(([k, n]) => opt(k, k === 'any' ? 'Any (answers all schools)' : n)));
const checkbox = (name, value, label) => { const l = el('label', 'check'); const i = el('input'); i.type = 'checkbox'; i.name = name; i.value = value; l.append(i, ` ${label}`); return l; };
$('mLangs').replaceChildren(...LANGS.map(([k, n]) => checkbox('lang', k, n)));
$('mChecks').replaceChildren(...CHECKS.map(([k, n]) => checkbox('check', k, n)));
const checked = (name) => [...document.querySelectorAll(`#dMuftiForm input[name=${name}]:checked`)].map((i) => i.value);

function muftiCard(m) {
  const li = el('li', `mufti-card${m.active ? '' : ' inactive'}`);
  const head = el('div', 'mufti-head');
  head.append(el('span', 'mufti-avatar', (m.name || '?').trim()[0]));
  const id = el('div');
  id.append(el('b', '', `${m.title ? `${m.title} ` : ''}${m.name}${m.active ? '' : ' (inactive)'}`), el('small', '', m.email), el('small', '', [m.qualification, m.institution].filter(Boolean).join(' · ')));
  head.append(id);
  const tags = el('div', 'mufti-tags');
  tags.append(el('span', 'tag', madhhabName(m.madhhab)), ...m.languages.map((l) => el('span', 'tag', langName(l))));
  const v = el('p', 'mufti-verified');
  v.innerHTML = icon('shield');
  v.append(CHECKS.filter(([k]) => m.verification?.[k]).map(([, n]) => n).join(' · ') || 'No checks recorded');
  const notes = m.verification?.notes ? el('p', 'note', `Notes: ${m.verification.notes}`) : '';
  const when_ = el('p', 'note', `Checked by ${m.verifiedBy || 'the admin'} · ${when(m.verifiedAt || m.created)}`);
  const actions = el('div', 'row');
  const edit = el('button', '', 'Edit'); edit.onclick = () => openForm(m);
  const pass = el('button', '', 'New first password');
  pass.onclick = async () => {
    if (!confirm(`Give ${m.name} a new first password? Their current password stops working.`)) return;
    try { const r = await qa.newPassword(m.uid); showPassword(m.name, r.password); } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
  };
  const toggle = el('button', m.active ? 'danger' : '', m.active ? 'Make inactive' : 'Make active');
  toggle.onclick = async () => { try { await qa.editMufti(m.uid, { active: !m.active }); loadMuftis(); } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; } };
  actions.append(edit, pass, toggle);
  li.append(head, tags, v, ...(notes ? [notes] : []), when_, actions);
  return li;
}
async function loadMuftis() {
  $('dMuftis').replaceChildren(el('li', 'note', 'Loading…'));
  try { muftiList = (await qa.adminMuftis()).muftis; $('dMuftis').replaceChildren(...muftiList.map(muftiCard)); if (!muftiList.length) $('dMuftis').replaceChildren(el('li', 'note', 'No muftis yet. Add the first one.')); } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
}
function showPassword(name, password) {
  $('dPassFor').textContent = name; $('dPass').textContent = password; $('dPassBox').hidden = false;
  $('dPassBox').scrollIntoView({ block: 'center' });
}
$('dPassCopy').onclick = () => navigator.clipboard?.writeText($('dPass').textContent).then(() => { $('dPassCopy').textContent = 'Copied'; });
function openForm(m = null) {
  editing = m;
  $('dMuftiForm').hidden = false; $('dPassBox').hidden = true;
  $('dFormTitle').textContent = m ? `Edit ${m.name}` : 'Add a mufti';
  $('mSave').textContent = m ? 'Save' : 'Add mufti';
  $('mEmail').value = m?.email || ''; $('mEmail').disabled = Boolean(m);
  $('mName').value = m?.name || ''; $('mTitle').value = m?.title ?? 'Mufti'; $('mMadhhab').value = m?.madhhab || 'hanafi';
  $('mQual').value = m?.qualification || ''; $('mInst').value = m?.institution || ''; $('mBio').value = m?.bio || '';
  $('mNotes').value = m?.verification?.notes || '';
  for (const i of document.querySelectorAll('#dMuftiForm input[name=lang]')) i.checked = m ? m.languages.includes(i.value) : i.value === 'en' || i.value === 'ur';
  for (const i of document.querySelectorAll('#dMuftiForm input[name=check]')) i.checked = Boolean(m?.verification?.[i.value]);
  $('mActiveWrap').hidden = !m; $('mActive').checked = m ? m.active : true;
  $('mMsg').textContent = '';
  $('mName').focus();
}
$('dAddMufti').onclick = () => openForm();
$('mCancel').onclick = () => { $('dMuftiForm').hidden = true; };
$('dMuftiForm').onsubmit = async (e) => {
  e.preventDefault();
  const data = {
    email: $('mEmail').value.trim(), name: $('mName').value, title: $('mTitle').value, madhhab: $('mMadhhab').value, qualification: $('mQual').value,
    institution: $('mInst').value, bio: $('mBio').value, languages: checked('lang'),
    verification: { ...Object.fromEntries(CHECKS.map(([k]) => [k, checked('check').includes(k)])), notes: $('mNotes').value },
  };
  if (!editing && !checked('check').length && !confirm('No verification is ticked. Add this mufti anyway?')) return;
  $('mMsg').textContent = 'Saving…';
  try {
    if (editing) { await qa.editMufti(editing.uid, { ...data, active: $('mActive').checked }); $('dMuftiForm').hidden = true; }
    else {
      const r = await qa.addMufti(data);
      $('dMuftiForm').hidden = true;
      if (r.password) showPassword(r.mufti.name, r.password);
      else $('dMsg').textContent = `✓ ${r.mufti.name} already had an account: they sign in with their own password.`;
    }
    loadMuftis();
  } catch (err) { $('mMsg').textContent = `${cap(err.message)}.`; }
};

// ---- Admin: the users ----
let uOffset = 0, uQuery = '';
const ago = (t) => { const d = Math.round((Date.now() - t) / 86400000); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
function userRow(u) {
  const li = el('li', `user-row${u.disabled ? ' off' : ''}`);
  const head = el('div', 'user-head');
  head.append(el('span', 'mufti-avatar small-av', (u.name || '?').trim()[0]?.toUpperCase() || '?'));
  const id = el('div');
  id.append(el('b', '', `${u.name || 'No name'}${u.disabled ? ' · disabled' : ''}`), el('small', '', u.email || 'Passkey account (no email)'),
    el('small', 'note', `Joined ${when(u.created)} · last seen ${ago(u.seen)}`));
  head.append(id);
  const actions = el('div', 'row');
  const exp = el('button', '', 'Export data');
  exp.onclick = async () => {
    try { const data = await qa.exportUser(u.uid); saveFile(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `quran-recite-user-${u.uid}.json`); }
    catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
  };
  const tog = el('button', u.disabled ? '' : 'danger', u.disabled ? 'Enable' : 'Disable');
  tog.onclick = async () => {
    if (!u.disabled && !confirm(`Disable ${u.name || 'this account'}? They are signed out at once and cannot sign in until you enable them.`)) return;
    try { const r = await qa.disableUser(u.uid, !u.disabled); Object.assign(u, r.user); li.replaceWith(userRow(u)); } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
  };
  if (u.uid === me.id) tog.hidden = true;
  actions.append(exp, tog);
  li.append(head, actions);
  return li;
}
async function loadUsers(fresh) {
  if (fresh) { uOffset = 0; $('uList').replaceChildren(el('li', 'note', 'Loading…')); }
  try {
    const r = await qa.users(uQuery, uOffset);
    const s = r.stats;
    $('uStats').replaceChildren(...[[s.users, 'users'], [s.activeWeek, 'active this week'], [s.disabled, 'disabled']].map(([n, l]) => {
      const d = el('div', 'desk-stat'); d.append(el('b', '', String(n)), el('small', '', l)); return d;
    }));
    if (fresh) $('uList').replaceChildren();
    $('uList').append(...r.users.map(userRow));
    if (fresh && !r.users.length) $('uList').replaceChildren(el('li', 'note', uQuery ? 'No one matches.' : 'No accounts listed yet.'));
    uOffset += r.users.length;
    $('uMore').hidden = uOffset >= r.total;
  } catch (err) { $('dMsg').textContent = `${cap(err.message)}.`; }
}
$('uGo').onclick = () => { uQuery = $('uSearch').value.trim(); loadUsers(true); };
$('uSearch').onkeydown = (e) => { if (e.key === 'Enter') $('uGo').click(); };
$('uMore').onclick = () => loadUsers(false);

// ---- Admin: the backups ----
function backupRow(b) {
  const li = el('li', 'backup-row');
  const t = el('div');
  t.append(el('b', '', new Date(b.uploaded).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })), el('small', '', `${b.accounts} accounts · ${sizeText(b.size)}`));
  const dl = el('button', '', 'Download');
  dl.onclick = async () => { try { saveFile(await qa.backupFile(b.name), `quran-recite-${b.name}`); } catch (err) { $('bMsg').textContent = `${cap(err.message)}.`; } };
  const rs = el('button', '', 'Restore missing');
  rs.onclick = async () => {
    if (prompt(`Put back what is missing from the backup of ${new Date(b.uploaded).toLocaleDateString()}? Nothing that is there now is changed. Type RESTORE to go on.`) !== 'RESTORE') return;
    $('bMsg').textContent = 'Restoring…';
    try {
      const r = (await qa.restore(b.name)).restored;
      $('bMsg').textContent = `✓ Put back ${r.accounts} account${r.accounts === 1 ? '' : 's'}, ${r.q} question${r.q === 1 ? '' : 's'} and ${r.m} message${r.m === 1 ? '' : 's'}.`;
    } catch (err) { $('bMsg').textContent = `${cap(err.message)}.`; }
  };
  const row = el('div', 'row'); row.append(dl, rs);
  li.append(t, row);
  return li;
}
async function loadBackups() {
  $('bList').replaceChildren(el('li', 'note', 'Loading…'));
  try {
    const r = await qa.backups();
    const l = r.last;
    $('bLast').className = `backup-last ${l ? (l.ok ? 'ok' : 'bad') : ''}`;
    $('bLast').textContent = !r.r2 ? 'R2 is not switched on yet, so backups cannot be made. Turn it on in Cloudflare and set R2_ENABLED (see the README).'
      : !l ? 'No backup yet: the first is made tonight, or tap “Back up now”.'
        : l.ok ? `✓ Last backup ${when(l.at)}: ${l.accounts} accounts, ${l.questions} questions.` : `✗ The last backup failed ${when(l.at)}: ${l.error}`;
    $('bNow').disabled = !r.r2;
    $('bList').replaceChildren(...r.backups.map(backupRow));
  } catch (err) { $('bList').replaceChildren(); $('bMsg').textContent = `${cap(err.message)}.`; }
}
$('bNow').onclick = async () => {
  $('bMsg').textContent = 'Backing up…'; $('bNow').disabled = true;
  try { const r = await qa.backupNow(); $('bMsg').textContent = `✓ Saved: ${r.accounts} accounts, ${sizeText(r.size)}.`; loadBackups(); } catch (err) { $('bMsg').textContent = `${cap(err.message)}.`; }
  $('bNow').disabled = false;
};

start();
