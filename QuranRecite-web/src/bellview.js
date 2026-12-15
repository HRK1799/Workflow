// The bell at the top right: one place for what needs you. Answers from the Mufti (new first), the reminders of the
// last hours (salat, water, adhkar) and those coming up, with a way to the reminder settings. The red count is the
// new answers plus the reminders that came since the bell was last opened.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const SEEN = 'bellSeen';
const seenAt = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const KIND_ICON = { salat: 'clock', water: 'drop', adhkar: 'beads' };
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayWord = (t) => {
  const d = new Date(t), now = new Date();
  const k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  return k === 0 ? '' : k === 1 ? 'Tomorrow ' : k === -1 ? 'Yesterday ' : `${d.toLocaleDateString([], { weekday: 'short' })} `;
};
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

/**
 * reminders: { around() } (reminderview). answers(): the asker's questions as last loaded (askview's check()).
 * go(where, detail): opens a page: 'ask' (a question id), 'reminders', 'prayer', 'water', 'adhkar'.
 */
export function initBell({ reminders, refreshAnswers, go }) {
  let questions = [];
  let lastLook = 0; // when the bell was opened before this time: newer reminders are marked new
  const unread = () => questions.filter((q) => q.unread);

  function badge() {
    const { past } = reminders.around();
    const n = unread().length + past.filter((r) => r.at > seenAt()).length;
    $('bellCount').hidden = !n;
    $('bellCount').textContent = n > 9 ? '9+' : String(n);
    $('bellBtn').setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
    $('bellBtn').classList.toggle('has-new', n > 0);
  }

  function reminderRow(r, past) {
    const li = el('li');
    const b = el('button', `bell-row kind-${r.kind}${past && r.at > lastLook ? ' new' : ''}`);
    b.innerHTML = `<span class="bell-ic">${icon(KIND_ICON[r.kind] || 'bell')}</span>`;
    const t = el('span', 'bell-text');
    t.append(el('b', '', r.title), el('small', '', past ? `${time(r.at)} · ${ago(r.at)}` : `${dayWord(r.at)}${time(r.at)}`));
    b.append(t);
    b.onclick = () => { close(); go(r.kind === 'salat' ? 'prayer' : r.kind, r); };
    li.append(b);
    return li;
  }
  function answerRow(q) {
    const li = el('li');
    const b = el('button', `bell-row kind-answer${q.unread ? ' new' : ''}`);
    b.innerHTML = `<span class="bell-ic">${icon('mosque')}</span>`;
    const t = el('span', 'bell-text');
    t.append(el('b', '', q.title), el('small', '', `${q.unread ? 'New answer from the Mufti' : 'Answered'} · ${ago(q.answered || q.updated)}`));
    b.append(t);
    b.onclick = () => { close(); go('ask', q.id); };
    li.append(b);
    return li;
  }
  function section(title, rows, empty) {
    const s = el('section', 'bell-section');
    s.append(el('h3', '', title));
    if (rows.length) { const ul = el('ul', 'bell-list'); ul.append(...rows); s.append(ul); } else if (empty) s.append(el('p', 'note', empty));
    return s;
  }

  function render() {
    const { past, next, any } = reminders.around();
    const answered = questions.filter((q) => q.unread || q.status === 'answered').slice(0, 5);
    const parts = [];
    if (answered.length) parts.push(section('From the Mufti', answered.map(answerRow)));
    parts.push(section('Earlier', [...past].reverse().slice(0, 6).map((r) => reminderRow(r, true)), any ? 'No reminders in the last hours.' : ''));
    parts.push(section('Coming up', next.slice(0, 8).map((r) => reminderRow(r, false)),
      any ? 'Nothing more in the next 24 hours.' : 'No reminders are on. Choose salat, water and adhkar reminders in the settings.'));
    $('bellBody').replaceChildren(...parts);
  }

  async function open() {
    lastLook = seenAt();
    render();
    $('bellSheet').hidden = false;
    document.body.classList.add('sheet-open');
    try { localStorage.setItem(SEEN, String(Date.now())); } catch { /* fine */ }
    badge();
    const r = await refreshAnswers().catch(() => null);
    if (r) { questions = r; render(); badge(); }
  }
  function close() { $('bellSheet').hidden = true; document.body.classList.remove('sheet-open'); }
  $('bellBtn').onclick = open;
  $('bellClose').onclick = close;
  $('bellSettings').onclick = () => { close(); go('reminders'); };
  $('bellSheet').addEventListener('click', (e) => { if (e.target === $('bellSheet')) close(); });

  setInterval(() => { if (!document.hidden) badge(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) badge(); });
  queueMicrotask(badge);
  return {
    /** The asker's questions changed (loaded or read). */
    setAnswers(list) { questions = list || []; badge(); if (!$('bellSheet').hidden) render(); },
    badge,
  };
}
