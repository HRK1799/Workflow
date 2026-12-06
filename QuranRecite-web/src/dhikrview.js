// The Dhikr tab: a library of adhkar and duas from the Quran and the Sunnah, each with its source, and a counter
// whose picture grows as you count. Counts, favourites and the day streak stay on this phone; nothing is ranked.
import { FREE_GOALS, filterItems, stepsOf, needsGoal, targetsOf, totalOf, startCount, tap, untap, counted, fraction, loadState,
  saveState, record, pushRecent, toggleFav, today, streak, dayKey } from './dhikr.js';
import { createStage, SCENE_IDS, sceneName } from './dhikrscenes.js';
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
  let stage = null;
  const still = () => !st.animations || reducedMotion();
  const sceneOf = (it) => st.scenes[it.id] || it.scene;
  const info = (extra = false) => ({
    f: fraction(cur.c, cur.it, cur.goal), count: cur.c.n + (cur.c.extra || 0), done: cur.c.done, extra,
  });

  // A soft click for each count and a chime at the end, made on the phone (no sound files). Off unless chosen.
  let audio = null;
  function sound(kind) {
    if (!st.sound) return;
    try {
      audio ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const now = audio.currentTime;
      const notes = kind === 'done' ? [[660, 0], [880, 0.12], [1320, 0.24]] : kind === 'step' ? [[660, 0], [990, 0.1]] : [[1500, 0]];
      for (const [hz, at] of notes) {
        const o = audio.createOscillator(), gn = audio.createGain();
        o.type = kind === 'tap' ? 'triangle' : 'sine'; o.frequency.value = hz;
        const len = kind === 'tap' ? 0.05 : 0.5;
        gn.gain.setValueAtTime(0.0001, now + at); gn.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.18 : 0.22, now + at + 0.005);
        gn.gain.exponentialRampToValueAtTime(0.0001, now + at + len);
        o.connect(gn).connect(audio.destination); o.start(now + at); o.stop(now + at + len + 0.02);
      }
    } catch { /* no sound on this browser */ }
  }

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
      ? (extra ? 'May Allah accept it. Keep going as long as you wish.' : 'Completed. May Allah accept it. Tap on to say more.')
      : target ? 'Tap the button or the picture' : 'Counting freely: tap as many times as you wish';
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
        renderGoal(); renderCount(); stage.show(sceneOf(it), info());
      };
      return b;
    }));
  }

  function renderPictures() {
    const it = cur.it, now = sceneOf(it);
    $('dhikrPics').replaceChildren(...SCENE_IDS.map((id) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(id === now));
      b.textContent = sceneName(id);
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
    cur.goal = st.goals[id] ?? 33;
    cur.c = open_[id] ? { ...startCount(), ...open_[id] } : startCount();
    st = pushRecent(st, id); save();
    $('dhikrCat').textContent = catName(it.cat);
    $('dhikrTitle').textContent = title(it);
    $('dhikrWhen').hidden = !it.when;
    $('dhikrWhen').textContent = it.when ? `When: ${it.when}` : '';
    $('dhikrVirtue').hidden = !it.virtue;
    $('dhikrVirtue').textContent = it.virtue || '';
    $('dhikrSrc').textContent = `Source: ${it.src}`;
    $('dhikrPicWrap').hidden = true;
    $('dhikrPicToggle').setAttribute('aria-expanded', 'false');
    renderFav();
    renderGoal();
    renderCount();
    renderPictures();
    $('dhikrSheet').hidden = false;
    document.body.classList.add('sheet-open');
    stage ||= createStage($('dhikrScene'), { still: still() });
    stage.setStill(still());
    stage.show(sceneOf(it), info());
    $('dhikrTap').focus({ preventScroll: true });
  }
  function close() {
    $('dhikrSheet').hidden = true;
    document.body.classList.remove('sheet-open');
    stage?.setStill(true);
    renderToday(); renderCats(); renderList();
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
    st = record(st, { id: cur.it.id, taps: 1, finished: r.done }); save();
    if (st.haptics) navigator.vibrate?.(r.done ? [30, 60, 30, 60, 60] : r.stepDone ? [25, 50, 25] : 10);
    sound(r.done ? 'done' : r.stepDone ? 'step' : 'tap');
    renderCount(); bump();
    if (r.stepDone && !r.done) stage.show(sceneOf(cur.it), info()); // the next part starts with a fresh picture
    else stage.tap(info(r.extra), at);
    if (r.done) {
      $('dhikrStatus').textContent = `${title(cur.it)} completed.`;
      celebrate(`${title(cur.it)}${total() > 1 ? ` ×${total().toLocaleString()}` : ''}: completed. May Allah accept it.`, 'check');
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
  $('dhikrPicToggle').onclick = () => {
    const open = $('dhikrPicWrap').hidden;
    $('dhikrPicWrap').hidden = !open;
    $('dhikrPicToggle').setAttribute('aria-expanded', String(open));
  };
  $('dhikrClose').onclick = close;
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
  $('dhikrSound').onchange = () => { st = { ...st, sound: $('dhikrSound').checked }; save(); if (st.sound) sound('tap'); };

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
