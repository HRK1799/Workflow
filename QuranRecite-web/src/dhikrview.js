// The Dhikr tab: a library of adhkar and duas from the Quran and the Sunnah, each with its source, and a counter
// whose picture grows as you count. Counts, favourites and the day streak stay on this phone; nothing is ranked.
import { FREE_GOALS, filterItems, stepsOf, needsGoal, targetsOf, totalOf, startCount, tap, fraction, loadState, saveState,
  record, pushRecent, toggleFav, today, streak, dayKey } from './dhikr.js';
import { drawScene, paint } from './dhikrscenes.js';
import { icon, setIcon } from './icons.js';
import { celebrate } from './celebrate.js';
import { reducedMotion } from './motion.js';

const $ = (id) => document.getElementById(id);
const CAT_ICON = { 'after-salah': 'mosque', 'morning-evening': 'sunrise', praise: 'sparkle', forgiveness: 'drop', salawat: 'heart',
  hardship: 'sun', provision: 'gift', protection: 'lock', sleep: 'moon', prophets: 'star', 'quran-duas': 'book', guidance: 'compass' };
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

export function initDhikr() {
  let data = null;
  let st = loadState();
  const view = { cat: '', q: '' };
  const cur = { it: null, c: startCount(), goal: 33 };
  // Counts in progress today, so closing the counter does not lose your place.
  const open_ = (() => { try { const o = JSON.parse(sessionStorage.getItem('dhikrNow') || '{}'); return o.day === dayKey() ? o.c || {} : {}; } catch { return {}; } })();
  const keepOpen = () => { try { sessionStorage.setItem('dhikrNow', JSON.stringify({ day: dayKey(), c: open_ })); } catch { /* fine */ } };
  const save = () => saveState(st);
  const byId = (id) => data?.items.find((x) => x.id === id);
  const catName = (id) => data?.categories.find((c) => c.id === id)?.name || '';
  // A short name: the transliteration's first phrase, cut at a word near 40 letters.
  const title = (it) => {
    const s = (it.tr || it.en).replace(/^[A-Z][a-z‘’']+( [A-Z][a-z‘’']+)?: /, '').split(/[.,:;(]/)[0].trim();
    if (s.length <= 42) return s;
    return `${s.slice(0, 40).replace(/\s+\S*$/, '')}…`;
  };

  // ---- Today ----
  function renderToday() {
    const t = today(st), s = streak(st);
    $('dhikrTodayTaps').textContent = t.taps.toLocaleString();
    $('dhikrTodayDone').textContent = String(t.done.length);
    $('dhikrStreak').textContent = String(s);
    $('dhikrStreakLabel').textContent = s === 1 ? 'day in a row' : 'days in a row';
  }

  // ---- Library ----
  function renderCats() {
    const cats = [{ id: '', name: 'All' }, ...(st.fav.length ? [{ id: 'fav', name: 'Favourites' }] : []), ...data.categories];
    if (view.cat === 'fav' && !st.fav.length) view.cat = '';
    $('dhikrCats').replaceChildren(...cats.map((c) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(view.cat === c.id));
      b.innerHTML = c.id === 'fav' ? icon('star-fill') : c.id ? icon(CAT_ICON[c.id] || 'beads') : '';
      b.append(c.name);
      b.onclick = () => { view.cat = c.id; renderCats(); renderList(); };
      return b;
    }));
  }

  function row(it) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'dhikr-row';
    const steps = stepsOf(it);
    const badge = steps.length > 1 ? `${steps.length} parts` : steps[0].n ? `×${steps[0].n}` : 'Your count';
    const done = today(st).done.includes(it.id);
    b.innerHTML = `<span class="dhikr-row-icon">${icon(CAT_ICON[it.cat] || 'beads')}</span>
      <span class="dhikr-row-text"><span class="dhikr-row-ar" lang="ar" dir="rtl"></span><b></b><small></small></span>
      <span class="dhikr-row-end"><span class="dhikr-badge"></span>${done ? `<span class="dhikr-done" title="Done today">${icon('check')}</span>` : ''}</span>`;
    b.querySelector('.dhikr-row-ar').textContent = it.ar || steps[0].ar;
    b.querySelector('b').textContent = title(it);
    b.querySelector('small').textContent = it.en;
    b.querySelector('.dhikr-badge').textContent = it.quran ? `Quran · ${badge}` : badge;
    b.setAttribute('aria-label', `${title(it)}. ${it.en} ${badge}.${done ? ' Done today.' : ''}`);
    b.onclick = () => open(it.id);
    li.append(b);
    return li;
  }

  function renderList() {
    let items = view.cat === 'fav' ? data.items.filter((x) => st.fav.includes(x.id)) : data.items;
    items = filterItems(items, { cat: view.cat === 'fav' ? '' : view.cat, q: view.q });
    $('dhikrList').replaceChildren(...items.map(row));
    $('dhikrResults').textContent = view.q || view.cat
      ? (items.length ? plural(items.length, 'result') : 'Nothing found. Try another word, or All.')
      : `${data.items.length} adhkar and duas, each with its source`;
    const recent = st.recent.map(byId).filter(Boolean);
    $('dhikrRecentWrap').hidden = !recent.length || Boolean(view.q);
    $('dhikrRecent').replaceChildren(...recent.map((it) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.innerHTML = icon(CAT_ICON[it.cat] || 'beads');
      b.append(title(it));
      b.onclick = () => open(it.id);
      return b;
    }));
  }

  // ---- Counter ----
  const total = () => totalOf(cur.it, cur.goal);
  function renderCount(fresh = false) {
    const it = cur.it, steps = stepsOf(it), targets = targetsOf(it, cur.goal);
    const step = steps[cur.c.step], target = targets[cur.c.step];
    const f = fraction(cur.c, it, cur.goal);
    const lit = paint($('dhikrScene'), f);
    if (fresh && lit && st.animations && !reducedMotion()) {
      lit.classList.remove('pop'); void lit.getBBox?.(); lit.classList.add('pop');
    }
    $('dhikrN').textContent = cur.c.n.toLocaleString();
    $('dhikrOf').textContent = target ? `of ${target.toLocaleString()}` : 'counted';
    $('dhikrCard').classList.toggle('finished', cur.c.done);
    $('dhikrHint').textContent = cur.c.done ? 'Completed. May Allah accept it from you.' : 'Tap the picture to count';
    $('dhikrTap').setAttribute('aria-label', cur.c.done ? 'Completed' : `Count. ${cur.c.n} ${target ? `of ${target}` : 'counted'}`);
    // Text: the current step's, for a sequence.
    $('dhikrAr').textContent = step.ar || it.ar;
    $('dhikrAr').classList.toggle('quran', Boolean(it.quran));
    $('dhikrTr').textContent = step.tr || it.tr || '';
    $('dhikrEn').textContent = step.en || it.en;
    $('dhikrSteps').hidden = steps.length < 2;
    $('dhikrSteps').replaceChildren(...steps.map((s, k) => {
      const li = document.createElement('li');
      li.className = k < cur.c.step || (cur.c.done && k === cur.c.step) ? 'done' : k === cur.c.step ? 'now' : '';
      li.textContent = `${(s.tr || s.en).split(',')[0]} ×${s.n}`;
      if (k === cur.c.step && !cur.c.done) li.setAttribute('aria-current', 'step');
      return li;
    }));
    open_[it.id] = cur.c;
    keepOpen();
  }

  function renderGoal() {
    const it = cur.it;
    $('dhikrGoalWrap').hidden = !needsGoal(it);
    $('dhikrGoal').replaceChildren(...FREE_GOALS.map((g) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(cur.goal === g));
      b.textContent = g ? String(g) : 'No limit';
      b.onclick = () => {
        cur.goal = g; st = { ...st, goals: { ...st.goals, [it.id]: g } }; save();
        if (cur.c.done || (g && cur.c.n >= g)) cur.c = startCount();
        renderGoal(); renderCount();
      };
      return b;
    }));
  }

  function open(id) {
    const it = byId(id);
    if (!it) return;
    cur.it = it;
    cur.goal = st.goals[id] ?? 33;
    cur.c = open_[id] && !open_[id].done ? open_[id] : startCount();
    st = pushRecent(st, id); save();
    $('dhikrCat').textContent = catName(it.cat);
    $('dhikrTitle').textContent = title(it);
    drawScene($('dhikrScene'), it.scene);
    $('dhikrWhen').hidden = !it.when;
    $('dhikrWhen').textContent = it.when ? `When: ${it.when}` : '';
    $('dhikrVirtue').hidden = !it.virtue;
    $('dhikrVirtue').textContent = it.virtue || '';
    $('dhikrSrc').textContent = `Source: ${it.src}`;
    renderFav();
    renderGoal();
    renderCount();
    $('dhikrSheet').classList.toggle('still', !st.animations);
    $('dhikrSheet').hidden = false;
    document.body.classList.add('sheet-open');
    $('dhikrTap').focus({ preventScroll: true });
  }
  function close() {
    $('dhikrSheet').hidden = true;
    document.body.classList.remove('sheet-open');
    renderToday(); renderCats(); renderList();
  }
  function renderFav() {
    const on = st.fav.includes(cur.it.id);
    setIcon($('dhikrFav'), on ? 'star-fill' : 'star');
    $('dhikrFav').setAttribute('aria-pressed', String(on));
    $('dhikrFav').setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites');
  }

  function count() {
    if (!cur.it || cur.c.done) return;
    const r = tap(cur.c, cur.it, cur.goal);
    cur.c = r.c;
    st = record(st, { id: cur.it.id, taps: 1, finished: r.done }); save();
    if (st.haptics) navigator.vibrate?.(r.done ? [30, 60, 30, 60, 60] : r.stepDone ? [25, 50, 25] : 8);
    renderCount(true);
    if (st.animations && !reducedMotion()) {
      const p = $('dhikrPlus');
      p.classList.remove('go'); void p.offsetWidth; p.classList.add('go');
    }
    if (r.done) {
      $('dhikrStatus').textContent = `${title(cur.it)} completed.`;
      celebrate(`${title(cur.it)}${total() > 1 ? ` ×${total().toLocaleString()}` : ''}: completed. May Allah accept it.`, 'check');
    } else if (r.stepDone) {
      const next = stepsOf(cur.it)[cur.c.step];
      $('dhikrStatus').textContent = `Next: ${next.tr || next.en}, ${next.n} times.`;
    }
  }

  $('dhikrTap').onclick = count;
  $('dhikrClose').onclick = close;
  $('dhikrReset').onclick = () => { cur.c = startCount(); $('dhikrStatus').textContent = 'Started again.'; renderCount(); };
  $('dhikrFav').onclick = () => { st = toggleFav(st, cur.it.id); save(); renderFav(); };
  document.addEventListener('keydown', (e) => {
    if ($('dhikrSheet').hidden) return;
    if (e.key === 'Escape') close();
  });
  $('dhikrSearch').oninput = () => { view.q = $('dhikrSearch').value; renderList(); };

  // ---- Settings ----
  $('dhikrAnim').checked = st.animations;
  $('dhikrHaptic').checked = st.haptics;
  $('dhikrAnim').onchange = () => { st = { ...st, animations: $('dhikrAnim').checked }; save(); };
  $('dhikrHaptic').onchange = () => { st = { ...st, haptics: $('dhikrHaptic').checked }; save(); };
  $('dhikrHapticNote').hidden = 'vibrate' in navigator;

  async function show() {
    renderToday();
    if (data) return;
    $('dhikrList').setAttribute('aria-busy', 'true');
    try {
      data = (await import('./dhikr.json')).default;
      renderCats(); renderList();
    } catch {
      $('dhikrResults').textContent = 'The library could not be loaded. Check your connection and open Dhikr again.';
    }
    $('dhikrList').removeAttribute('aria-busy');
  }
  return { show, open: async (id) => { await show(); open(id); } };
}
