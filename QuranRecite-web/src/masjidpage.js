// A masjid's public page (masjid.html?m=<id>): today's jamaat times as the masjid set them, when they were last
// confirmed, a planned change, facilities, following and reporting a mistake. Opens without an account.
import { installIcons, icon } from './icons.js';
import { signedIn } from './account.js';
import { pushState } from './push.js';
import { net, follow, unfollow, isFollowing, refreshFollows, publicUrl, deskUrl, signInFirst, networkAvailable } from './masjidnet.js';
import { t, say, langPicker, dateText } from './masjidtext.js';
import { istNow, clock, planned, nextJamaat, isStale } from './masjidtimes.js';
import { el, timesTable, planBox } from './masjidui.js';
import { accountsCard } from './masjidmoney.js';

installIcons();
const page = document.getElementById('page');
const id = new URLSearchParams(location.search).get('m') || '';
let m = null, followNote = '', drawn = '', accounts = null, month = '';

const button = (cls, ic, label, onclick) => { const b = el('button', cls); b.innerHTML = icon(ic); b.append(el('span', '', label)); b.onclick = onclick; return b; };
const linkTo = (href, ic, label) => { const a = el('a', 'btn'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = icon(ic); a.append(el('span', '', label)); return a; };
const maps = () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${m.lat},${m.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`);

function head() {
  const c = el('section', 'card');
  const name = el('h2', 'mj-name', m.name);
  name.dir = 'auto';
  const tag = el('span', 'mj-tag');
  tag.innerHTML = icon('shield');
  tag.append(t('verified', dateText(m.verifiedAt, { month: 'long', year: 'numeric' })));
  const place = el('p', 'mj-place', [m.address, m.city, m.pin].filter(Boolean).join(', '));
  place.dir = 'auto';
  const on = isFollowing(m.id);
  const note = el('p', 'say', followNote);
  note.setAttribute('role', 'status');
  const f = button(on ? '' : 'primary', on ? 'check' : 'bell', t(on ? 'following' : 'follow'), async () => {
    f.disabled = true;
    if (on) { await unfollow(m.id); followNote = ''; } else followNote = t({ on: 'followOn', 'needs-home-screen': 'followIOS', 'no-push': 'followNoPush' }[await follow(m)]);
    render();
  });
  f.setAttribute('aria-pressed', String(on));
  const sh = button('', 'share', t('share'), async () => {
    const data = { title: m.name, text: `${m.name}: ${t('times')}`, url: publicUrl(m.id) };
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(data.url); note.textContent = t('copied'); } catch { note.textContent = data.url; }
  });
  const row = el('div', 'mj-actions');
  row.append(f, linkTo(maps(), 'pin', t('directions')), sh);
  c.append(name, place, tag, row, note);
  return c;
}

function nextCard() {
  const n = nextJamaat(m);
  const left = n.min - istNow().min + (n.tomorrow ? 1440 : 0);
  const c = el('section', 'mj-next');
  const a = el('div'), b = el('div');
  a.append(el('p', '', t('nextJamaat')), el('b', '', t(n.k)));
  const time = el('b', '', clock(n.min)); time.dir = 'ltr';
  const wait = !left ? t('nowT') : t('inTime', left >= 60 ? t('hm', Math.floor(left / 60), left % 60) : t('mins', left));
  b.append(el('p', '', n.tomorrow ? `${t('tomorrow')} · ${wait}` : wait), time);
  c.append(a, b);
  return c;
}

function timesCard(stale) {
  const c = el('section', 'card');
  const { date } = istNow();
  c.append(el('h2', '', t('times')));
  if (stale) c.append(el('p', 'mj-stale', t('stale', dateText(m.confirmedAt))));
  c.append(timesTable(m, date, stale ? null : nextJamaat(m)));
  const p = planned(m, date);
  if (p) c.append(planBox(m, p));
  c.append(el('p', 'note', [stale ? '' : t('confirmedBy', dateText(m.confirmedAt)), t('ist')].filter(Boolean).join(' · ')));
  return c;
}

function reportCard() {
  const d = el('details', 'card');
  d.append(el('summary', '', t('reportTitle')));
  if (!signedIn()) { d.append(button('wide', 'user', t('reportSignIn'), () => signInFirst('masjid.html'))); return d; }
  const f = el('form', 'form-stack');
  const s = el('select'); s.id = 'rAbout'; s.setAttribute('aria-label', t('reportTitle'));
  s.append(...[['times', 'rTimes'], ['place', 'rPlace'], ['closed', 'rClosed'], ['other', 'rOther']].map(([v, k]) => Object.assign(el('option', '', t(k)), { value: v })));
  const l = el('label', '', t('reportHint')); l.htmlFor = 'rText';
  const x = el('textarea'); x.id = 'rText'; x.maxLength = 300; x.rows = 2;
  const go = el('button', 'primary', t('send'));
  const note = el('p', 'say'); note.setAttribute('role', 'status');
  f.append(s, l, x, go, note);
  f.onsubmit = async (e) => {
    e.preventDefault();
    go.disabled = true;
    try { await net.report(m.id, { about: s.value, text: x.value }); f.replaceChildren(el('p', 'say ok', t('reportSent'))); } catch (err) { note.className = 'say error'; note.textContent = say(err.message); go.disabled = false; }
  };
  d.append(f);
  return d;
}

function render() {
  if (!m) return;
  document.title = `${m.name} · Read Quran`;
  const stale = isStale(m);
  const parts = [head()];
  if (!stale) parts.push(nextCard()); // a next jamaat nobody has confirmed lately would be a guess
  parts.push(timesCard(stale));
  if (accounts) parts.push(accountsCard(accounts, month, (x) => { month = x; }));
  if (m.facilities.length || m.about) {
    const c = el('section', 'card');
    if (m.facilities.length) { const ul = el('ul', 'mj-chips'); ul.append(...m.facilities.map((x) => el('li', 'mj-tag', t(x)))); c.append(el('h2', '', t('facilities')), ul); }
    if (m.about) { const p = el('p', 'mj-about', m.about); p.dir = 'auto'; c.append(p); }
    parts.push(c);
  }
  parts.push(reportCard());
  const team = el('p', 'note center'); const a = el('a', '', t('onTeam')); a.href = deskUrl(); team.append(a); parts.push(team);
  page.replaceChildren(...parts);
  drawn = istNow().date;
}
/** Every half minute: the countdown, and the whole page when the day has changed. Never a form being filled in. */
function tick() {
  if (!m || document.hidden) return;
  const old = page.querySelector('.mj-next');
  if (drawn !== istNow().date && !page.querySelector('details[open]')) render();
  else if (old) {
    old.replaceWith(nextCard());
    page.querySelector('.mj-times')?.replaceWith(timesTable(m, istNow().date, nextJamaat(m)));
  }
}

async function load(first) {
  if (first) page.replaceChildren(el('p', 'note center', t('loading')));
  try {
    if (!networkAvailable()) throw Object.assign(new Error('not set up'), { status: 503 });
    const fresh = /^m[a-z0-9]{9}$/.test(id) ? await net.one(id) : null;
    if (!fresh) throw Object.assign(new Error('not found'), { status: 404 });
    const changed = JSON.stringify(fresh) !== JSON.stringify(m);
    m = fresh;
    if (first) net.accounts(id).then((a) => { accounts = a; if (a && !page.querySelector('details[open]')) render(); }).catch(() => {}); // the page does not wait for them
    if (first || (changed && !page.querySelector('details[open]'))) render();
  } catch (e) {
    if (!first) return; // what is shown stays
    const c = el('section', 'card center');
    c.append(el('p', '', t(e.status === 404 ? 'notFound' : 'offline')));
    if (e.status !== 404) c.append(button('primary', 'refresh', t('retry'), () => load(true)));
    page.replaceChildren(c);
  }
}
langPicker(document.getElementById('lang'), () => { followNote = ''; if (m) render(); else load(true); refreshFollows(); });
setInterval(tick, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (m) load(false); } });
load(true).then(async () => {
  refreshFollows();
  // Followed before, but the notifications have since been turned off.
  if (m && isFollowing(m.id) && (await pushState()) !== 'on') { followNote = t((await pushState()) === 'needs-home-screen' ? 'followIOS' : 'followNoPush'); render(); }
});
