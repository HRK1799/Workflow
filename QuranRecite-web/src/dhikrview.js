// The Dhikr tab: a library of adhkar and duas from the Quran and the Sunnah, each with its source, and a counter
// whose picture grows as you count. Counts, favourites and the day streak stay on this phone; nothing is ranked.
import { FREE_GOALS, validGoal, narratedOf, filterItems, stepsOf, targetsOf, totalOf, startCount, tap, untap, counted, fraction, loadState,
  saveState, record, pushRecent, toggleFav, today, streak, dayKey } from './dhikr.js';
import { createStage, drawThumb, SCENE_IDS, sceneName } from './dhikrscenes.js';
import { icon, setIcon } from './icons.js';
import { play, unlock, ready } from './dhikrsound.js';
import { reducedMotion } from './motion.js';
import { loadMine } from './myadhkar.js';

const $ = (id) => document.getElementById(id);
const CAT_ICON = { 'after-salah': 'mosque', 'morning-evening': 'sunrise', praise: 'sparkle', forgiveness: 'drop', salawat: 'heart',
  hardship: 'sun', provision: 'gift', protection: 'lock', sleep: 'moon', prophets: 'star', 'quran-duas': 'book', guidance: 'compass', healing: 'heart', travel: 'pin', mine: 'book' };
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

export function initDhikr() {
  let data = null;
  let st = loadState();
  const view = { cat: '', q: '' };
  const cur = { it: null, c: startCount(), goal: null };
  // Counts in progress today, so closing the counter does not lose your place.
  const open_ = (() => { try { const o = JSON.parse(sessionStorage.getItem('dhikrNow') || '{}'); return o.day === dayKey() ? o.c || {} : {}; } catch { return {}; } })();
  const keepOpen = () => { try { sessionStorage.setItem('dhikrNow', JSON.stringify({ day: dayKey(), c: open_ })); } catch { /* fine */ } };
  const save = () => saveState(st);
  // Library entries, and the reciter's own adhkar from the Quran (built on the Adhkar page).
  const byId = (id) => (id.startsWith('my-') ? loadMine().find((x) => x.id === id) : data?.items.find((x) => x.id === id));
  const catName = (id) => (id === 'mine' ? 'My adhkar' : data?.categories.find((c) => c.id === id)?.name || '');
  // A short name: the transliteration's first phrase, cut at a word near 40 letters.
  const title = (it) => {
    if (it.name) return it.name;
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

  // ---- Start counting: the most said adhkar, one tap away, with today's count of each ----
  const QUICK = ['pr-subhanallah', 'pr-alhamdulillah', 'pr-allahuakbar', 'fo-astaghfirullah', 'pr-tahlil', 'sa-salli'];
  const QUICK_NAME = { 'sa-salli': 'Salawat' };
  function renderQuick() {
    $('dhikrQuick').replaceChildren(...QUICK.map(byId).filter(Boolean).map((it) => {
      const b = document.createElement('button');
      b.className = 'dhikr-q';
      const ar = Object.assign(document.createElement('span'), { className: 'dhikr-q-ar', lang: 'ar', dir: 'rtl', textContent: it.ar });
      const name = Object.assign(document.createElement('small'), { textContent: QUICK_NAME[it.id] || title(it) });
      const c = open_[it.id], n = c ? counted(c, it, st.goals[it.id] ?? null) : 0;
      b.append(ar, name);
      if (n) b.append(Object.assign(document.createElement('span'), { className: 'dhikr-q-count', textContent: `${n.toLocaleString()} today` }));
      b.setAttribute('aria-label', `${title(it)}${n ? `, ${n} counted today` : ''}`);
      b.onclick = () => open(it.id);
      return b;
    }));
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
  let stage = null;
  const still = () => !st.animations || reducedMotion();
  const sceneOf = (it) => st.scenes[it.id] || it.scene;
  const info = (extra = false) => ({
    f: fraction(cur.c, cur.it, cur.goal), count: cur.c.n + (cur.c.extra || 0), done: cur.c.done, extra,
  });

  // A gentle sound that suits the picture (src/dhikrsound.js), on unless turned off. Phones allow sound only after a
  // click or the end of a touch, so it is woken up on opening the counter, on turning sound on, and at the end of a
  // touch while it is not running yet.
  const sound = (kind) => { if (st.sound) play(sceneOf(cur.it), kind, counted(cur.c, cur.it, cur.goal)); };
  function renderSound() {
    const b = $('dhikrSoundToggle');
    b.setAttribute('aria-pressed', String(st.sound));
    setIcon(b, st.sound ? 'volume' : 'mute');
    b.setAttribute('aria-label', st.sound ? 'Sound on. Turn off' : 'Sound off. Turn on');
    b.title = st.sound ? 'Sound on' : 'Sound off';
    $('dhikrSound').checked = st.sound;
  }
  function setSound(on) {
    st = { ...st, sound: on, soundChosen: true }; save(); renderSound();
    if (on) { unlock(); play(cur.it ? sceneOf(cur.it) : 'beads', 'tap', 0); }
  }
  const wake = () => { if (st.sound && !ready()) unlock(); };
  for (const el of ['dhikrTap', 'dhikrScene']) { $(el).addEventListener('pointerup', wake); $(el).addEventListener('touchend', wake, { passive: true }); }

  function renderCount() {
    const it = cur.it, steps = stepsOf(it), targets = targetsOf(it, cur.goal);
    const step = steps[cur.c.step], target = targets[cur.c.step];
    const extra = cur.c.extra || 0;
    $('dhikrN').textContent = cur.c.n.toLocaleString();
    $('dhikrOf').textContent = target ? `/ ${target.toLocaleString()}` : '';
    $('dhikrExtra').hidden = !extra;
    $('dhikrExtra').textContent = `+${extra.toLocaleString()} more`;
    $('dhikrCard').classList.toggle('finished', cur.c.done);
    $('dhikrHint').textContent = cur.c.done
      ? (extra ? 'May Allah accept it. Keep going as long as you wish.'
        : 'Completed. May Allah accept it. Tap on to say more.')
      : target ? 'Tap the button, or anywhere on the picture' : 'Counting freely: tap as many times as you wish';
    const f = fraction(cur.c, it, cur.goal);
    $('dhikrTap').style.setProperty('--p', String(cur.c.done ? 1 : f));
    $('dhikrTap').setAttribute('aria-label', cur.c.done
      ? `Count more. ${counted(cur.c, it, cur.goal)} counted`
      : `Count. ${cur.c.n} ${target ? `of ${target}` : 'counted'}`);
    $('dhikrUndo').disabled = counted(cur.c, it, cur.goal) === 0;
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
  function bump() {
    if (still()) return;
    const n = $('dhikrN');
    n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump');
  }

  // Count to: every one-phrase entry. The narrated count comes first and is marked; any other number is the reciter's choice.
  function chooseGoal(g) {
    const it = cur.it, goals = { ...st.goals };
    if (g === null) delete goals[it.id]; else goals[it.id] = g;
    cur.goal = g; st = { ...st, goals }; save();
    const t = targetsOf(it, g)[0];
    if (cur.c.done || (t && cur.c.n >= t)) cur.c = startCount();
    renderGoal(); renderCount(); stage.show(sceneOf(it), info());
  }
  function renderGoal() {
    const it = cur.it, single = stepsOf(it).length === 1, narrated = narratedOf(it), target = targetsOf(it, cur.goal)[0];
    $('dhikrGoalToggle').hidden = !single;
    if (!single) { $('dhikrGoalWrap').hidden = true; return; }
    $('dhikrGoalLabel').textContent = target ? `Count to ${target.toLocaleString()}` : 'Count: no limit';
    const opts = [...(narrated ? [narrated] : []), ...FREE_GOALS.filter((g) => g !== narrated)];
    if (target && !opts.includes(target)) opts.splice(opts.length - 1, 0, target);
    $('dhikrGoal').replaceChildren(...opts.map((g) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(target === g));
      b.textContent = g ? g.toLocaleString() : 'No limit';
      if (g && g === narrated) { const m = document.createElement('small'); m.textContent = 'narrated'; b.append(m); }
      b.onclick = () => chooseGoal(g === narrated ? null : g);
      return b;
    }));
  }

  // The pictures, each with a small still preview (drawn once, when the chooser first opens).
  const thumbs = {};
  function renderPictures() {
    const it = cur.it, now = sceneOf(it), drawn = !$('dhikrPicWrap').hidden;
    $('dhikrPics').replaceChildren(...SCENE_IDS.map((id) => {
      const b = document.createElement('button');
      b.className = 'pic-card';
      b.setAttribute('aria-pressed', String(id === now));
      if (drawn && !thumbs[id]) { thumbs[id] = document.createElement('canvas'); drawThumb(thumbs[id], id, 132); }
      if (thumbs[id]) b.append(thumbs[id]); else b.append(Object.assign(document.createElement('span'), { className: 'pic-ph' }));
      b.append(Object.assign(document.createElement('span'), { textContent: sceneName(id) }));
      b.onclick = () => {
        const scenes = { ...st.scenes };
        if (id === it.scene) delete scenes[it.id]; else scenes[it.id] = id;
        st = { ...st, scenes }; save();
        stage.show(id, info()); renderPictures();
        $('dhikrPicName').textContent = sceneName(id);
      };
      return b;
    }));
    $('dhikrPicName').textContent = sceneName(now);
  }

  function open(id) {
    const it = byId(id);
    if (!it) return;
    cur.it = it;
    cur.goal = st.goals[id] ?? it.goal ?? null; // it.goal: the count chosen when building your own
    cur.c = open_[id] ? { ...startCount(), ...open_[id] } : startCount();
    st = pushRecent(st, id); save();
    $('dhikrCat').textContent = catName(it.cat);
    $('dhikrTitle').textContent = title(it);
    $('dhikrWhen').hidden = !it.when;
    $('dhikrWhen').textContent = it.when ? `When: ${it.when}` : '';
    $('dhikrVirtue').hidden = !it.virtue;
    $('dhikrVirtue').textContent = it.virtue || '';
    $('dhikrSrc').textContent = `Source: ${it.src}`;
    $('dhikrAbout').open = false;
    $('dhikrAbout').querySelector('summary').textContent = it.when || it.virtue ? 'When to say it, and its source' : 'Source';
    $('dhikrBody').scrollTop = 0;
    $('dhikrPicWrap').hidden = true;
    $('dhikrPicToggle').setAttribute('aria-expanded', 'false');
    $('dhikrGoalWrap').hidden = true;
    $('dhikrGoalToggle').setAttribute('aria-expanded', 'false');
    $('dhikrGoalOwn').value = '';
    renderSound();
    if (st.sound) unlock(); // opened by a click: sound may start here
    renderFav();
    renderGoal();
    renderCount();
    renderPictures();
    $('dhikrSheet').hidden = false;
    document.body.classList.add('sheet-open');
    stage ||= createStage($('dhikrScene'), { still: still(), backdrop: $('dhikrBackdrop'), onTone: (dark) => $('dhikrCard').classList.toggle('scene-dark', dark) });
    stage.setStill(still());
    stage.show(sceneOf(it), info());
    $('dhikrTap').focus({ preventScroll: true });
  }
  function close() {
    $('dhikrSheet').hidden = true;
    document.body.classList.remove('sheet-open');
    stage?.setStill(true);
    renderToday(); renderQuick(); renderCats(); renderList();
  }
  function renderFav() {
    const on = st.fav.includes(cur.it.id);
    setIcon($('dhikrFav'), on ? 'star-fill' : 'star');
    $('dhikrFav').setAttribute('aria-pressed', String(on));
    $('dhikrFav').setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites');
  }

  function count(at = null) {
    if (!cur.it) return;
    const r = tap(cur.c, cur.it, cur.goal);
    cur.c = r.c;
    // Sound and vibration first, so they land with the finger.
    const round = !r.done && !r.stepDone && !r.extra && !targetsOf(cur.it, cur.goal)[cur.c.step] && cur.c.n % 33 === 0;
    sound(r.done ? 'done' : r.stepDone ? 'step' : round ? 'round' : 'tap');
    if (st.haptics) navigator.vibrate?.(r.done ? [30, 60, 30, 60, 60] : r.stepDone ? [25, 50, 25] : 10);
    st = record(st, { id: cur.it.id, taps: 1, finished: r.done }); save();
    renderCount(); bump();
    if (r.stepDone && !r.done) stage.show(sceneOf(cur.it), info()); // the next part starts with a fresh picture
    else stage.tap(info(r.extra), at);
    if (r.done) {
      // Shown in the hint under the button (no toast over the counter's buttons).
      $('dhikrStatus').textContent = `${title(cur.it)}${total() > 1 ? ` ×${total().toLocaleString()}` : ''} completed. May Allah accept it.`;
    } else if (r.stepDone) {
      const next = stepsOf(cur.it)[cur.c.step];
      $('dhikrStatus').textContent = `Next: ${next.tr || next.en}, ${next.n} times.`;
    }
  }
  const total = () => totalOf(cur.it, cur.goal);

  // Counting answers on the press, not the release. The picture counts too; the button also takes Enter and Space.
  $('dhikrTap').addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); count(); } });
  $('dhikrTap').addEventListener('click', (e) => { if (e.detail === 0) count(); });
  $('dhikrScene').addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); count(stage.point(e.clientX, e.clientY)); } });
  $('dhikrUndo').onclick = () => {
    const before = counted(cur.c, cur.it, cur.goal);
    cur.c = untap(cur.c, cur.it, cur.goal);
    if (counted(cur.c, cur.it, cur.goal) < before) { st = record(st, { id: cur.it.id, taps: -1 }); save(); }
    $('dhikrStatus').textContent = 'One count taken back.';
    renderCount(); stage.show(sceneOf(cur.it), info());
  };
  const panel = (btn, wrap) => () => {
    const show = $(wrap).hidden;
    for (const [b, w] of [['dhikrPicToggle', 'dhikrPicWrap'], ['dhikrGoalToggle', 'dhikrGoalWrap']]) {
      $(w).hidden = !(show && w === wrap);
      $(b).setAttribute('aria-expanded', String(show && w === wrap));
    }
    if (show && wrap === 'dhikrPicWrap') renderPictures(); // draws the previews the first time
  };
  // Each panel's × closes it (the button below that opened it does too).
  for (const x of document.querySelectorAll('#dhikrSheet [data-panel-close]')) {
    x.onclick = () => {
      const wrap = x.closest('.dhikr-panel');
      wrap.hidden = true;
      const btn = wrap.id === 'dhikrPicWrap' ? 'dhikrPicToggle' : 'dhikrGoalToggle';
      $(btn).setAttribute('aria-expanded', 'false');
      $(btn).focus({ preventScroll: true });
    };
  }
  // The whole picture counts: a tap on the open space around the words counts too (a click, so scrolling does not).
  $('dhikrBody').addEventListener('click', (e) => { if (e.target === $('dhikrBody')) count(stage.point(e.clientX, e.clientY)); });
  $('dhikrPicToggle').onclick = panel('dhikrPicToggle', 'dhikrPicWrap');
  $('dhikrGoalToggle').onclick = panel('dhikrGoalToggle', 'dhikrGoalWrap');
  $('dhikrGoalForm').onsubmit = (e) => {
    e.preventDefault();
    const g = Number($('dhikrGoalOwn').value);
    if (!validGoal(g) || g < 1) { $('dhikrGoalOwn').setCustomValidity('A whole number from 1 to 9999'); $('dhikrGoalOwn').reportValidity(); return; }
    $('dhikrGoalOwn').setCustomValidity('');
    chooseGoal(g === narratedOf(cur.it) ? null : g);
    $('dhikrGoalOwn').value = '';
  };
  $('dhikrGoalOwn').oninput = () => $('dhikrGoalOwn').setCustomValidity('');
  $('dhikrSoundToggle').onclick = () => setSound(!st.sound);
  $('dhikrClose').onclick = close;
  // On a wide screen the card floats: tapping outside it closes it.
  $('dhikrSheet').addEventListener('click', (e) => { if (e.target === $('dhikrSheet')) close(); });
  $('dhikrReset').onclick = () => { cur.c = startCount(); $('dhikrStatus').textContent = 'Started again.'; renderCount(); stage.show(sceneOf(cur.it), info()); };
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
  $('dhikrSound').checked = st.sound;
  $('dhikrSound').onchange = () => setSound($('dhikrSound').checked);

  async function show() {
    renderToday();
    if (data) return;
    $('dhikrList').setAttribute('aria-busy', 'true');
    try {
      data = (await import('./dhikr.json')).default;
      renderQuick(); renderCats(); renderList();
    } catch {
      $('dhikrResults').textContent = 'The library could not be loaded. Check your connection and open Dhikr again.';
    }
    $('dhikrList').removeAttribute('aria-busy');
  }
  return { show, open: async (id) => { await show(); open(id); } };
}
