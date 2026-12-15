// The Ask a Mufti page of the app: the asker's questions, asking a new one (written or recorded, with photos or
// documents), the answered questions others chose to share, and the muftis. A question opens in a sheet with its
// conversation, where the asker can add a follow-up.
import { signedIn, accountsAvailable } from './account.js';
import { qa, MADHHABS, LANGS, CHECKS, madhhabName, langName, statusOf, when, renderThread, composer } from './qa.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const opt = (v, t) => Object.assign(document.createElement('option'), { value: v, textContent: t });

/** onBadge(n): the number of new answers, for the More page. */
export function initAsk({ onBadge = () => {} } = {}) {
  let pane = 'mine', files = false, current = null;
  const pref = (() => { try { return JSON.parse(localStorage.getItem('askPref') || '{}'); } catch { return {}; } })();
  $('askMadhhab').replaceChildren(...MADHHABS.map(([k, n]) => opt(k, n)));
  $('askLang').replaceChildren(...LANGS.map(([k, n]) => opt(k, n)));
  $('askMadhhab').value = pref.madhhab || 'any';
  $('askLang').value = pref.lang || 'en';
  const keepPref = () => { try { localStorage.setItem('askPref', JSON.stringify({ madhhab: $('askMadhhab').value, lang: $('askLang').value })); } catch { /* fine */ } };
  $('askMadhhab').onchange = keepPref; $('askLang').onchange = keepPref;

  function setPane(p) {
    pane = p;
    for (const b of document.querySelectorAll('[data-ask]')) b.setAttribute('aria-selected', String(b.dataset.ask === p));
    for (const s of document.querySelectorAll('#tab-ask .ask-pane')) s.hidden = s.dataset.pane !== p;
    $('askMsg').textContent = '';
    load();
  }
  for (const b of document.querySelectorAll('[data-ask]')) b.onclick = () => setPane(b.dataset.ask);
  for (const b of document.querySelectorAll('[data-ask-go]')) b.onclick = () => setPane(b.dataset.askGo);

  // ---- Asking ----
  const ask = composer($('askCompose'), {
    placeholder: 'Describe your situation and your question. You can also record it, and attach a photo or a document.',
    sendLabel: 'Send my question', required: 'Write your question, or record it.', canAttach: () => files,
    onSend: async (m) => {
      const r = await qa.ask({ ...m, title: $('askTitle').value, madhhab: $('askMadhhab').value, lang: $('askLang').value, share: $('askShare').checked });
      $('askTitle').value = ''; $('askShare').checked = false;
      setPane('mine');
      $('askMsg').textContent = '✓ Your question was sent. You will see the answer here.';
      openQuestion(r.question.id);
    },
  });

  // ---- Lists ----
  function questionRow(q) {
    const li = el('li');
    const b = el('button', 'ask-row');
    const st = statusOf(q, 'asker');
    b.append(el('span', `ask-badge tone-${st.tone}`, st.label), el('b', '', q.title),
      el('small', '', `${madhhabName(q.madhhab)} · ${langName(q.lang)} · ${when(q.updated)}`));
    b.insertAdjacentHTML('beforeend', icon('right'));
    b.onclick = () => openQuestion(q.id);
    li.append(b);
    return li;
  }
  function muftiCard(m) {
    const li = el('li', 'mufti-card');
    const head = el('div', 'mufti-head');
    head.append(el('span', 'mufti-avatar', (m.name || '?').trim()[0]));
    const id = el('div');
    id.append(el('b', '', `${m.title ? `${m.title} ` : ''}${m.name}`), el('small', '', [m.qualification, m.institution].filter(Boolean).join(' · ')));
    head.append(id);
    li.append(head);
    const tags = el('div', 'mufti-tags');
    tags.append(el('span', 'tag', madhhabName(m.madhhab)), ...m.languages.map((l) => el('span', 'tag', langName(l))));
    li.append(tags);
    if (m.bio) li.append(el('p', 'mufti-bio', m.bio));
    const v = el('p', 'mufti-verified');
    v.innerHTML = icon('shield');
    v.append(m.verified.length ? `Verified: ${CHECKS.filter(([k]) => m.verified.includes(k)).map(([, n]) => n.replace(' checked', '').toLowerCase()).join(', ')}` : 'Added by Quran Recite');
    li.append(v);
    return li;
  }
  function sharedItem(q) {
    const li = el('li', 'shared-q');
    const d = el('details');
    const s = el('summary');
    s.append(el('b', '', q.title), el('small', '', `${madhhabName(q.madhhab)}${q.mufti ? ` · answered by ${q.mufti.title ? `${q.mufti.title} ` : ''}${q.mufti.name}` : ''}`));
    d.append(s);
    for (const m of q.messages) {
      if (!m.text) continue;
      const p = el('div', `shared-msg ${m.role}`);
      p.append(el('span', 'shared-who', m.role === 'mufti' ? 'Answer' : 'Question'), el('p', '', m.text));
      d.append(p);
    }
    li.append(d);
    return li;
  }

  let loading = 0;
  async function load() {
    const n = ++loading;
    const inside = signedIn();
    $('askSignedOut').hidden = inside || pane === 'shared' || pane === 'muftis';
    if (!accountsAvailable()) { $('askMsg').textContent = 'Questions are not set up on this site yet.'; return; }
    try {
      if (pane === 'muftis') {
        const r = await qa.muftis();
        if (n !== loading) return;
        files = r.files;
        $('askMuftis').replaceChildren(...r.muftis.map(muftiCard));
        $('askMsg').textContent = r.muftis.length ? '' : 'Muftis are being added. Please check back soon.';
      } else if (pane === 'shared') {
        const r = await qa.shared();
        if (n !== loading) return;
        $('askShared').replaceChildren(...r.questions.map(sharedItem));
        $('askMsg').textContent = r.questions.length ? '' : 'No shared answers yet.';
      } else if (inside) {
        if (pane === 'new') { const r = await qa.muftis(); files = r.files; ask.render(); return; }
        const r = await qa.mine();
        if (n !== loading) return;
        $('askMine').replaceChildren(...r.questions.map(questionRow));
        $('askEmpty').hidden = r.questions.length > 0;
        badge(r.questions);
      } else {
        $('askMine').replaceChildren(); $('askEmpty').hidden = true;
      }
    } catch (e) { if (n === loading) $('askMsg').textContent = `${e.message.replace(/^./, (c) => c.toUpperCase())}.`; }
  }
  function badge(list) {
    const n = list.filter((q) => q.unread).length;
    $('askNewCount').hidden = !n; $('askNewCount').textContent = String(n);
    onBadge(n, list);
  }

  // ---- One question ----
  const follow = composer($('askFollow'), {
    placeholder: 'Add a follow-up question or more details…', sendLabel: 'Send follow-up', canAttach: () => files,
    onSend: async (m) => { const r = await qa.reply(current, m); show(r); load(); },
  });
  function show(r) {
    const q = r.question;
    files = r.files;
    current = q.id;
    $('askSheetTitle').textContent = q.title;
    $('askSheetMeta').textContent = `${madhhabName(q.madhhab)} · ${langName(q.lang)}`;
    const st = statusOf(q, 'asker');
    $('askSheetStatus').className = `ask-status tone-${st.tone}`;
    $('askSheetStatus').textContent = q.mufti && q.status !== 'open' ? `${st.label} · ${q.mufti.title ? `${q.mufti.title} ` : ''}${q.mufti.name}` : st.label;
    renderThread($('askThread'), r, 'asker');
    $('askFollow').hidden = q.status === 'closed';
    follow.render();
    $('askSheetShare').checked = q.share;
    $('askSheetCloseQ').hidden = q.status === 'closed';
    $('askSheetMsg').textContent = '';
  }
  async function openQuestion(id) {
    $('askSheet').hidden = false;
    document.body.classList.add('sheet-open');
    $('askThread').replaceChildren(el('p', 'note', 'Loading…'));
    try { show(await qa.question(id)); load(); } catch (e) { $('askThread').replaceChildren(el('p', 'note', e.message)); }
  }
  const closeSheet = () => { $('askSheet').hidden = true; document.body.classList.remove('sheet-open'); for (const a of $('askThread').querySelectorAll('audio')) a.pause(); };
  $('askSheetClose').onclick = closeSheet;
  $('askSheet').addEventListener('click', (e) => { if (e.target === $('askSheet')) closeSheet(); });
  $('askSheetShare').onchange = async () => {
    try { await qa.share(current, $('askSheetShare').checked); $('askSheetMsg').textContent = $('askSheetShare').checked ? '✓ It will be shared without your name once answered.' : '✓ Not shared.'; } catch (e) { $('askSheetMsg').textContent = e.message; }
  };
  $('askSheetCloseQ').onclick = async () => { try { await qa.close(current); show(await qa.question(current)); load(); } catch (e) { $('askSheetMsg').textContent = e.message; } };
  $('askSheetDelete').onclick = async () => {
    if (!confirm('Delete this question, its answer and its files? This cannot be undone.')) return;
    try { await qa.remove(current); closeSheet(); load(); } catch (e) { $('askSheetMsg').textContent = e.message; }
  };

  /** Checks for new answers quietly (the app opening). */
  async function check() {
    if (!signedIn() || !accountsAvailable()) return onBadge(0, []);
    try { badge((await qa.mine()).questions); } catch { /* offline */ }
  }
  return { show: () => setPane(pane), check, open: (id) => { setPane('mine'); openQuestion(id); } };
}
