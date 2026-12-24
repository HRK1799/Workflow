// The masjid desk (masjid-desk.html): the committee registers its masjid; its leads and muezzin keep the jamaat times,
// details and team; the admin checks and verifies masjids. What each person may do is decided by the server.
import { installIcons, icon } from './icons.js';
import { signedIn } from './account.js';
import { upload, fileProblem, saveFile } from './qa.js';
import { net, pageUrl, publicUrl, deskUrl, signInFirst, networkAvailable } from './masjidnet.js';
import { t, say, langPicker, dateText } from './masjidtext.js';
import { istNow, minutes, toHHMM, timesOn, planned, parsePlace, DAILY } from './masjidtimes.js';
import { el, planBox } from './masjidui.js';
import { drawPoster } from './masjidposter.js';

installIcons();
const $ = (id) => document.getElementById(id);
const DRAFT = 'masjidDraft';
const FACILITIES = ['women', 'wudu', 'toilets', 'parking', 'wheelchair', 'classes', 'funeral'];
const DEFAULTS = { fajr: '05:45', dhuhr: '13:15', asr: '17:00', maghrib: { after: 5 }, isha: '20:15', jumuah: ['13:30'] };
let me = null, tab = 'mine', open = null, joinToken = '';

const btn = (cls, ic, label, onclick) => { const b = el('button', cls); b.type = 'button'; if (ic) b.innerHTML = icon(ic); b.append(el('span', '', label)); b.onclick = onclick; return b; };
const card = (title, ...kids) => { const c = el('section', 'card'); if (title) c.append(el('h2', '', title)); c.append(...kids); return c; };
const note = () => { const p = el('p', 'say'); p.setAttribute('role', 'status'); p.show = (x, kind = 'ok') => { p.className = `say ${kind}`; p.textContent = x; }; return p; };
const tag = (status) => el('span', `mj-tag${{ pending: ' wait', rejected: ' off', suspended: ' off' }[status] || ''}`, t({ pending: 'sPending', verified: 'sVerified', rejected: 'sRejected', suspended: 'sSuspended' }[status]));
let n = 0;
/** A label and its control. */
function field(label, input, kids = []) { input.id ||= `f${n += 1}`; const l = el('label', '', label); l.htmlFor = input.id; return [l, input, ...kids]; }
const input = (value = '', props = {}) => Object.assign(el('input'), { value, ...props });
const select = (options, value) => { const s = el('select'); s.append(...options.map(([v, x]) => Object.assign(el('option', '', x), { value: v }))); s.value = value; return s; };
const check = (label, on = false) => { const l = el('label', 'check'); const i = Object.assign(el('input'), { type: 'checkbox', checked: on }); l.append(i, ` ${label}`); l.input = i; return l; };
/** Runs a server call from a button: off while it runs, and says what went wrong. */
async function run(b, p, work) { b.disabled = true; p.show(t('working')); try { await work(); } catch (e) { p.show(say(e.message), 'error'); } b.disabled = false; }

// ---- The times editor, for registering and for the team ----
function timesEditor(start, onChange = () => {}) {
  const box = el('div');
  const v = JSON.parse(JSON.stringify(start));
  const stepper = (label, value, set) => {
    const i = input(value, { type: 'time', step: 60 });
    i.setAttribute('aria-label', label);
    const move = (d) => { i.value = toHHMM(Math.max(0, Math.min(1439, (i.value ? minutes(i.value) : 720) + d))); set(i.value); };
    i.onchange = () => set(i.value);
    const less = el('button', '', '−'), more = el('button', '', '+');
    less.type = more.type = 'button';
    less.setAttribute('aria-label', `${label}: ${t('earlier')}`); more.setAttribute('aria-label', `${label}: ${t('later')}`);
    less.onclick = () => move(-5); more.onclick = () => move(5);
    const s = el('div', 'mj-step'); s.append(less, i, more);
    return s;
  };
  function draw() {
    const rows = [];
    for (const k of DAILY) {
      const r = el('div', 'mj-time');
      if (k !== 'maghrib') { r.append(el('label', '', t(k)), stepper(t(k), v[k], (x) => { v[k] = x; onChange(); })); rows.push(r); continue; }
      const sun = typeof v.maghrib === 'object';
      const how = select([['sun', t('bySunset')], ['fixed', t('fixed')]], sun ? 'sun' : 'fixed');
      how.setAttribute('aria-label', t('maghribSet'));
      how.onchange = () => { v.maghrib = how.value === 'sun' ? { after: 5 } : '18:30'; onChange(); draw(); };
      r.className = 'mj-time sun';
      const left = el('div'); left.append(el('label', '', t(k)), how);
      if (sun) {
        const i = input(v.maghrib.after, { type: 'number', min: 0, max: 30, inputMode: 'numeric' });
        i.setAttribute('aria-label', t('bySunset'));
        i.oninput = () => { v.maghrib = { after: i.value === '' ? NaN : Number(i.value) }; onChange(); };
        const s = el('div', 'mj-step'); s.append(i); r.append(left, s);
      } else r.append(left, stepper(t(k), v.maghrib, (x) => { v.maghrib = x; onChange(); }));
      rows.push(r);
    }
    v.jumuah.forEach((x, j) => {
      const r = el('div', 'mj-time');
      const left = el('div'); left.append(el('label', '', v.jumuah.length > 1 ? `${t('jumuah')} ${j + 1}` : t('jumuah')), ' ', btn('link-like', '', t('remove'), () => { v.jumuah.splice(j, 1); onChange(); draw(); }));
      r.append(left, stepper(`${t('jumuah')} ${j + 1}`, x, (y) => { v.jumuah[j] = y; onChange(); }));
      rows.push(r);
    });
    if (v.jumuah.length < 3) rows.push(btn('link-like', 'plus', t('addJumuah'), () => { v.jumuah.push(v.jumuah.length ? toHHMM(Math.min(930, minutes(v.jumuah.at(-1) || '13:30') + 45)) : '13:30'); onChange(); draw(); }));
    box.replaceChildren(...rows);
  }
  draw();
  box.value = () => v;
  return box;
}

// ---- One masjid ----
function timesCard(m) {
  const today = istNow().date;
  const before = JSON.stringify(timesOn(m, today));
  const p = note();
  const ed = timesEditor(timesOn(m, today), () => sync());
  const later = check(t('fromLater'));
  const min = istNow(Date.now() + 86400000).date;
  const date = input('', { type: 'date', min });
  const when = el('div', 'form-stack'); when.append(...field(t('fromDate'), date));
  const extra = el('div'); extra.append(later, when);
  const go = btn('primary wide', 'check', '', () => run(go, p, async () => {
    if (!changed()) { Object.assign(m, await net.confirm(m.id)); p.show(t('confirmed')); return; }
    if (later.input.checked && !date.value) throw new Error('choose the date the new times start');
    const r = await net.times(m.id, ed.value(), later.input.checked ? date.value : '');
    showMasjid(Object.assign(m, r.masjid), r.told ? t('savedTold') : t('saved'));
  }));
  const changed = () => JSON.stringify(ed.value()) !== before;
  function sync() {
    const c = changed();
    go.querySelector('span').textContent = t(c ? 'saveTimes' : 'confirmTimes');
    extra.hidden = !c; when.hidden = !later.input.checked;
    p.textContent = '';
  }
  later.input.onchange = sync;
  const c = card(t('editTimes'), el('p', 'note', dateText(today, { weekday: 'long', day: 'numeric', month: 'long' })), ed, extra, go, p, el('p', 'note', t('weekly')));
  const plan = planned(m, today);
  if (plan) {
    const box = planBox({ times: m.times }, plan);
    const x = btn('link-like', '', t('cancelNext'), () => run(x, p, async () => showMasjid(Object.assign(m, await net.dropNext(m.id)), t('saved'))));
    box.append(x); c.append(box);
  }
  sync();
  c.say = p;
  return c;
}
function facilityChecks(on = []) {
  const f = el('fieldset'); f.append(el('legend', '', t('facilities')));
  const g = el('div', 'checks'); const list = FACILITIES.map((k) => [k, check(t(k), on.includes(k))]);
  g.append(...list.map(([, c]) => c)); f.append(g);
  f.value = () => list.filter(([, c]) => c.input.checked).map(([k]) => k);
  return f;
}
function detailsCard(m) {
  const address = input(m.address || '', { maxLength: 160 }), about = Object.assign(el('textarea'), { value: m.about || '', maxLength: 400, rows: 3 });
  const f = facilityChecks(m.facilities), p = note();
  const go = btn('primary', '', t('save'), () => run(go, p, async () => { Object.assign(m, await net.details(m.id, { address: address.value, about: about.value, facilities: f.value() })); p.show(t('saved')); }));
  const d = el('details', 'card'); const s = el('div', 'form-stack');
  s.append(...field(t('address'), address), f, ...field(t('about'), about), go, p, el('p', 'note', t('nameFixed')));
  d.append(el('summary', '', t('details')), s);
  return d;
}
function posterCard(m) {
  const p = note();
  const out = el('div');
  const go = btn('', 'qr', t('posterMake'), () => run(go, p, async () => {
    const blob = await new Promise((r) => { drawPoster(m, publicUrl(m.id)).then((c) => c.toBlob(r, 'image/png')); });
    const img = Object.assign(el('img', 'mj-poster'), { src: URL.createObjectURL(blob), alt: t('poster') });
    out.replaceChildren(img, btn('primary wide', 'download', t('download'), () => saveFile(blob, `masjid-poster-${m.id}.png`)));
    p.textContent = '';
  }));
  return card(t('poster'), el('p', '', t('posterText')), go, p, out);
}
async function shareText(text, p) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); p.show(t('copied')); } catch { /* the link is on the page to copy */ }
}
function teamCard(m) {
  const c = card(t('team')), body = el('div'), p = note();
  c.append(body, p);
  const load = async () => {
    const r = await net.team(m.id);
    const people = r.members.map((x) => {
      const row = el('div', 'mj-row'); const who = el('div');
      who.append(el('b', '', x.uid === r.me ? `${x.name || t('you')} (${t('you')})` : x.name || '?'), el('small', '', t(x.role)));
      const b = btn('small-btn', '', t(x.uid === r.me ? 'leave' : 'remove'), () => { if (confirm(t('sureRemove', x.name || '?'))) run(b, p, async () => { await net.removeMember(m.id, x.uid); if (x.uid === r.me) return start(); p.textContent = ''; await load(); }); });
      row.append(who, b); return row;
    });
    if (r.members.filter((x) => x.role === 'lead').length < 2) people.push(el('p', 'mj-plan', t('twoLeads')));
    const name = input('', { maxLength: 60 }), role = select([['helper', t('helper')], ['lead', t('lead')]], 'helper'), out = el('div');
    const inv = el('details'); const f = el('div', 'form-stack');
    const go = btn('primary', '', t('makeInvite'), () => run(go, p, async () => {
      const { token } = await net.invite(m.id, role.value, name.value);
      const url = new URL(deskUrl(`#join=${token}`), location.origin).href;
      out.replaceChildren(el('p', '', t('inviteReady', name.value.trim() || t('theirName'))), el('code', 'mj-link', url), btn('', 'share', t('share'), () => shareText(t('inviteMsg', m.name, url), p)));
      p.textContent = '';
    }));
    f.append(...field(t('theirName'), name), ...field(t('theirRole'), role), el('p', 'note', t('roleHelp')), go, out);
    inv.append(el('summary', '', t('invite')), f);
    const parts = [...people, inv];
    if (r.invites.length) parts.push(el('h3', '', t('openInvites')), ...r.invites.map((i) => {
      const row = el('div', 'mj-row'); const who = el('div'); who.append(el('b', '', i.name || '?'), el('small', '', `${t(i.role)} · ${dateText(i.exp)}`));
      const b = btn('small-btn', '', t('cancel'), () => run(b, p, async () => { await net.cancelInvite(m.id, i.id); p.textContent = ''; await load(); }));
      row.append(who, b); return row;
    }));
    if (r.reports.length) parts.push(el('h3', '', t('reports')), ...r.reports.map((x) => {
      const row = el('div', 'mj-row'); const what = el('div'); const words = el('span', '', x.text); words.dir = 'auto';
      what.append(el('b', '', t({ times: 'rTimes', place: 'rPlace', closed: 'rClosed', other: 'rOther' }[x.about])), el('small', '', dateText(x.at)), words);
      const b = btn('small-btn', '', t('done'), () => run(b, p, async () => { await net.reportDone(m.id, x.id); p.textContent = ''; await load(); }));
      row.append(what, b); return row;
    }));
    body.replaceChildren(...parts);
  };
  load().catch((e) => p.show(say(e.message), 'error'));
  return c;
}
function showMasjid(m, said = '') {
  open = m;
  const head = card('');
  const name = el('h2', 'mj-name', m.name); name.dir = 'auto';
  head.append(btn('link-like', '', `${document.documentElement.dir === 'rtl' ? '→' : '←'} ${t('back')}`, () => { open = null; start(); }), name, el('p', 'mj-place', m.city), tag(m.status), ' ', el('small', 'note', t(m.role === 'helper' ? 'helper' : 'lead')));
  if (m.status === 'pending') head.append(el('p', 'mj-plan', t('pendingNote')));
  if (m.reason) head.append(el('p', 'mj-stale', t('reason', m.reason)));
  const parts = [head];
  if (['pending', 'verified'].includes(m.status)) {
    if (m.status === 'verified') { const a = el('a', 'btn', t('openPage')); a.href = pageUrl(m.id); const r = el('div', 'mj-actions'); r.append(a); head.append(r); }
    const tc = timesCard(m); if (said) tc.say.show(said); parts.push(tc);
    if (m.role !== 'helper') parts.push(teamCard(m), detailsCard(m));
    if (m.status === 'verified') parts.push(posterCard(m));
  }
  $('view').replaceChildren(...parts);
}
function showMine() {
  const list = me.masjids.map((m) => {
    const b = el('button', 'mj-card'); const name = el('b', '', m.name); name.dir = 'auto';
    b.append(name, el('small', '', `${m.city} · ${t(m.role)}`), tag(m.status)); b.insertAdjacentHTML('beforeend', icon('right')); b.lastElementChild.classList.add('i-flip');
    b.onclick = () => { showMasjid(m); scrollTo(0, 0); };
    return b;
  });
  $('view').replaceChildren(...(list.length ? list : [card('', el('p', '', t('none')), btn('primary', 'plus', t('regTitle'), () => setTab('register')))]));
}

// ---- Registering: four steps, kept on this phone until sent ----
let draft = null, proof = [];
const blank = () => ({ step: 1, name: '', place: '', address: '', city: '', pin: '', managed: 'trust', facilities: [], people: [{ name: '', post: '', phone: '' }, { name: '', post: '', phone: '' }], times: DEFAULTS });
const keepDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* this visit only */ } };
function readDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT)); return d?.people?.length === 2 && d.times?.jumuah ? { ...blank(), ...d } : null; } catch { return null; } }
function showRegister() {
  draft ??= readDraft() ?? blank();
  const p = note(), body = el('div', 'form-stack'), s = draft.step;
  const bar = el('div', 'mj-bar'); const fill = el('i'); fill.style.width = `${s * 25}%`; bar.append(fill);
  const need = (ok, message) => { if (!ok) throw new Error(message); };
  let take; // reads the step into the draft; throws what is missing (the server checks everything again)
  if (s === 1) {
    const name = input(draft.name, { maxLength: 100 }), place = input(draft.place, { placeholder: t('placeHint'), autocomplete: 'off' }), address = input(draft.address, { maxLength: 160 }), city = input(draft.city, { maxLength: 60 });
    const pin = input(draft.pin, { maxLength: 6, inputMode: 'numeric', autocomplete: 'postal-code' }), managed = select(['trust', 'waqf', 'committee', 'other'].map((k) => [k, t(k)]), draft.managed), f = facilityChecks(draft.facilities);
    place.dir = 'ltr';
    const map = el('a', '', t('checkMap')); map.target = '_blank'; map.rel = 'noopener';
    const showMap = () => { const x = parsePlace(place.value); map.hidden = !x; if (x) map.href = `https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lng}#map=19/${x.lat}/${x.lng}`; };
    place.oninput = showMap; showMap();
    const here = btn('', 'pin', t('here'), () => {
      here.disabled = true;
      const no = () => { here.disabled = false; p.show(t('noPosition'), 'error'); };
      if (!navigator.geolocation) { no(); return; }
      navigator.geolocation.getCurrentPosition((g) => { place.value = `${g.coords.latitude.toFixed(5)}, ${g.coords.longitude.toFixed(5)}`; here.disabled = false; p.textContent = ''; showMap(); }, no, { enableHighAccuracy: true, timeout: 20000 });
    });
    body.append(...field(t('name'), name), ...field(t('place'), place), here, map, ...field(t('address'), address), ...field(t('city'), city), ...field(t('pin'), pin), ...field(t('managed'), managed), f);
    take = () => {
      Object.assign(draft, { name: name.value, place: place.value, address: address.value, city: city.value, pin: pin.value.trim(), managed: managed.value, facilities: f.value() });
      keepDraft();
      need(draft.name.trim().length > 2, 'enter the name of the masjid'); need(parsePlace(draft.place), 'add the place of the masjid'); need(draft.city.trim(), 'enter the city, town or village'); need(/^[1-9]\d{5}$/.test(draft.pin), 'enter the 6-digit PIN code');
    };
  } else if (s === 2) {
    body.append(el('p', '', t('peopleText')));
    const rows = draft.people.map((x, i) => {
      const r = { name: input(x.name, { maxLength: 60 }), post: input(x.post, { maxLength: 40 }), phone: input(x.phone, { type: 'tel', maxLength: 24, placeholder: '+91 98765 43210' }) };
      r.phone.dir = 'ltr';
      body.append(el('h3', '', t('person', i + 1)), ...field(t('pName'), r.name), ...field(t('post'), r.post), ...field(t('phone'), r.phone));
      return r;
    });
    take = () => {
      draft.people = rows.map((r) => ({ name: r.name.value, post: r.post.value, phone: r.phone.value.trim() })); keepDraft();
      need(draft.people.every((x) => x.name.trim()), 'enter two committee members'); need(draft.people.every((x) => x.phone.replace(/\D/g, '').length >= 7), 'enter a phone number for both committee members');
    };
  } else if (s === 3) {
    const ed = timesEditor(draft.times, () => { draft.times = ed.value(); keepDraft(); });
    body.append(ed);
    take = () => { draft.times = ed.value(); keepDraft(); };
  } else {
    const list = el('ul', 'mj-files');
    const show = () => list.replaceChildren(...proof.map((f) => { const li = el('li', 'mj-row'); li.append(el('span', '', f.name), btn('small-btn', '', t('remove'), () => { proof = proof.filter((x) => x !== f); show(); })); return li; }));
    show();
    if (me.files) {
      const pick = Object.assign(el('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,application/pdf', hidden: true });
      pick.onchange = async () => {
        const f = pick.files[0]; pick.value = '';
        if (!f) return;
        const bad = fileProblem(f);
        if (bad) { p.show(say(bad), 'error'); return; }
        await run(add, p, async () => { const r = await upload(f, f.name, null, '/masjids/upload'); proof.push({ key: r.key, name: f.name }); show(); p.textContent = ''; });
        add.disabled = proof.length >= 3;
      };
      const add = btn('', 'camera', t('addFile'), () => pick.click());
      body.append(el('p', '', t('proofText')), list, add, pick);
    } else body.append(el('p', '', t('proofLater')));
    const agree = check(t('agree')); body.append(agree);
    take = () => need(agree.input.checked, 'confirm that the committee has agreed');
  }
  if (s < 3) body.onchange = () => { try { take(); } catch { /* not filled in yet; kept as typed */ } };
  const go = btn('primary wide', '', t(s < 4 ? 'next' : 'sendReg'), () => run(go, p, async () => {
    take();
    if (s < 4) { draft.step += 1; keepDraft(); showRegister(); scrollTo(0, 0); return; }
    const { step, place, ...data } = draft;
    const m = await net.register({ ...data, ...parsePlace(place), proof: proof.map((f) => f.key), agree: true });
    draft = null; proof = [];
    try { localStorage.removeItem(DRAFT); } catch { /* fine */ }
    me.masjids.unshift(m); setTab('mine'); showMasjid(m); $('msg').textContent = t('regSent'); scrollTo(0, 0);
  }));
  body.append(go);
  if (s > 1) body.append(btn('link-like', '', t('back'), () => { try { take(); } catch { /* kept as typed */ } draft.step -= 1; keepDraft(); showRegister(); }));
  body.append(p);
  $('view').replaceChildren(card(t('regTitle'), el('p', 'note', t('step', s, t(`st${s}`))), bar, body));
}

// ---- The admin (in English) ----
let adminStatus = 'pending';
async function showAdmin() {
  const p = note();
  $('view').replaceChildren(card('', el('p', 'note', t('loading'))));
  let r;
  try { r = await net.admin(adminStatus); } catch (e) { $('view').replaceChildren(card('', el('p', 'error', say(e.message)))); return; }
  const c = r.counts;
  const s = select([['pending', `Waiting to be checked (${c.pending})`], ['verified', `Verified (${c.verified})`], ['suspended', `Paused (${c.suspended})`], ['rejected', `Declined (${c.rejected})`]], adminStatus);
  s.onchange = () => { adminStatus = s.value; showAdmin(); };
  const top = card('Masjids', el('div', 'form-stack')); top.lastElementChild.append(...field('Show', s)); top.append(p);
  const rows = r.masjids.map((m) => adminCard(m));
  if (!rows.length) rows.push(card('', el('p', 'note', 'None here.')));
  if (r.reports.length) rows.push(card(`Reported mistakes (${r.reports.length})`, ...r.reports.map((x) => {
    const row = el('div', 'mj-row'); const what = el('div'); what.append(el('b', '', x.name), el('small', '', `${x.about} · ${dateText(x.at)}`), el('span', '', x.text));
    const b = btn('small-btn', '', 'Done', () => run(b, p, async () => { await net.reportDone(x.mid, x.id); showAdmin(); })); row.append(what, b); return row;
  })));
  $('view').replaceChildren(top, ...rows);
}
function adminCard(m) {
  const p = note(), c = card(m.name);
  const dl = el('dl');
  const line = (k, v) => { if (v) { const dd = el('dd'); dd.append(v); dl.append(el('dt', '', k), dd); } };
  const map = el('a', '', `${m.lat}, ${m.lng}`); map.href = `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`; map.target = '_blank'; map.rel = 'noopener';
  line('Address', [m.address, m.city, m.pin].filter(Boolean).join(', ')); line('Place', map); line('Managed by', m.managed); line('Registered', dateText(m.created, { dateStyle: 'medium' }));
  for (const x of m.people ?? []) { const s = el('span', '', `${x.name}${x.post ? `, ${x.post}` : ''}: `); const a = el('a', '', x.phone); a.href = `tel:${x.phone.replace(/[^\d+]/g, '')}`; s.append(a); line('Committee', s); }
  if (m.proof.length) { const s = el('span'); m.proof.forEach((f) => { const a = f.url ? el('a', '', f.name) : el('span', '', f.name); if (f.url) { a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; } s.append(a, el('br')); }); line('Proof', s); }
  if (m.review?.reason) line('Reason', m.review.reason);
  if (m.review?.notes) line('Notes', m.review.notes);
  if (m.verifiedAt) line('Verified', dateText(m.verifiedAt, { dateStyle: 'medium' }));
  c.append(dl);
  const decide = (b, status, data) => run(b, p, async () => { await net.decide(m.id, { status, ...data }); await showAdmin(); });
  const due = m.status === 'verified' && Date.now() - m.verifiedAt > 365 * 86400000;
  if (due) c.append(el('p', 'mj-stale', 'Verified more than a year ago: check that the committee is still the same, and verify again.'));
  if (m.status === 'verified') {
    const a = el('a', 'btn', 'Open the public page'), r = el('div', 'mj-actions'); a.href = pageUrl(m.id);
    r.append(a, btn('', '', 'Manage times and team', () => { showMasjid(m); scrollTo(0, 0); })); c.append(r); // e.g. when its only lead has left
  }
  if (m.status !== 'verified' || due) {
    const checks = [['called', 'I called the masjid and spoke to both committee members'], ['board', 'I saw a photo of the notice board, or visited'], ['people', 'Two people I know, or who are known locally, confirmed it']].map(([k, x]) => [k, check(x)]);
    const notes = Object.assign(el('textarea'), { rows: 2, maxLength: 600 });
    const f = el('div', 'form-stack'); f.append(...checks.map(([, x]) => x), ...field('Notes (only you see them)', notes));
    const ok = btn('primary', 'shield', 'Verify this masjid', () => decide(ok, 'verified', { checks: Object.fromEntries(checks.map(([k, x]) => [k, x.input.checked])), notes: notes.value }));
    f.append(ok); c.append(f);
  }
  const no = { pending: ['rejected', 'Decline'], verified: ['suspended', 'Pause this page'] }[m.status];
  if (no) {
    const d = el('details'), why = input('', { maxLength: 300 }), f = el('div', 'form-stack');
    const b = btn('danger', '', no[1], () => decide(b, no[0], { reason: why.value }));
    f.append(...field('Reason (the committee sees it)', why), b); d.append(el('summary', '', no[1]), f); c.append(d);
  }
  c.append(p);
  return c;
}

// ---- The desk ----
function drawTabs() {
  const tabs = [['mine', 'mine'], ['register', 'register'], ...(me.admin ? [['admin', 'admin']] : [])];
  $('tabs').hidden = false;
  $('tabs').replaceChildren(...tabs.map(([k, label]) => { const b = el('button', '', t(label)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === tab)); if (k === 'admin' && me.counts?.pending) b.append(' ', el('em', 'ask-dot', String(me.counts.pending))); b.onclick = () => setTab(k); return b; }));
}
function setTab(k) { tab = k; open = null; $('msg').textContent = ''; drawTabs(); ({ mine: showMine, register: showRegister, admin: showAdmin })[k](); }
function showJoin() {
  $('tabs').hidden = true;
  const p = note();
  const done = () => { joinToken = ''; history.replaceState(null, '', location.pathname); };
  const yes = btn('primary wide', 'check', t('join'), () => run(yes, p, async () => {
    const r = await net.join(joinToken); done(); await start();
    const m = me.masjids.find((x) => x.id === r.id); if (m) showMasjid(m);
    $('msg').textContent = t('joined');
  }));
  $('view').replaceChildren(card(t('joinTitle'), el('p', '', t('joinText')), yes, btn('link-like', '', t('notNow'), () => { done(); start(); }), p));
}
async function start() {
  $('msg').textContent = '';
  if (!networkAvailable()) { $('msg').textContent = 'Accounts are not set up on this site yet.'; return; }
  if (!signedIn()) {
    $('tabs').hidden = true;
    $('view').replaceChildren(card(t('signInTitle'), el('p', '', t('signInText')), btn('primary wide', 'user', t('signInBtn'), () => signInFirst('masjid-desk.html'))));
    return;
  }
  if (joinToken) { showJoin(); return; }
  try { me = await net.mine(); } catch (e) {
    if (!signedIn()) { start(); return; }
    $('view').replaceChildren(card('', el('p', '', e.status ? say(e.message) : t('offline')), btn('primary', 'refresh', t('retry'), start)));
    return;
  }
  setTab(tab);
}
function readAddress() {
  joinToken = location.hash.match(/^#join=([a-z0-9]{16,64})$/)?.[1] ?? '';
  const q = new URLSearchParams(location.search);
  if (q.has('register')) {
    tab = 'register';
    // From the finder's "Is this your masjid?": its name and place on the map, unless a form is already begun.
    if (!readDraft() && parsePlace(q.get('place'))) draft = { ...blank(), name: (q.get('name') || '').slice(0, 100), place: q.get('place') };
  }
}
readAddress();
addEventListener('hashchange', () => { readAddress(); start(); });
langPicker($('lang'), () => { if (!me || joinToken || !signedIn()) { start(); return; } const o = open; drawTabs(); if (o) showMasjid(o); else setTab(tab); });
start();
