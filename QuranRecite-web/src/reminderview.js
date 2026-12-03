// Reminders (salat and water, at three levels) and the Daily Ayah wallpaper card.
// Easy: snooze or turn off until the next salat. Medium: salat, recite the ayah shown first; water, take a photo
// while drinking and upload it to the water log on this phone, which stops the alarm (it is never sent to a server).
// Hard: custom, coming later. Each glass counts as about 200 ml toward the daily water target.
import { LEVELS, PRAYERS, SNOOZE_MIN, reminderSummaries, loadSettings, saveSettings, buildSchedule, nextSalatStart, allowedActions, clockAlarms, shortcutUrl } from './reminders.js';
import { GLASS_ML, GOALS_ML, waterPlan, logGlass, undoGlass, today as waterToday } from './water.js';
import { pushState, enablePush, syncSchedule, registerWorker, isIOS } from './push.js';
import { ayahAt } from './daily.js';
import { SURAHS } from './quran.js';
import { ayahText } from './ayahtext.js';
import { dailyAyah } from './daily.js';
import { drawWallpaper, canvasBlob } from './wallpaper.js';
import { shareWallpaper } from './share.js';
import { setIcon } from './icons.js';
import { celebrate, reached } from './celebrate.js';

const $ = (id) => document.getElementById(id);
const SNOOZES = 'reminderSnoozes';
const SHOWN = 'reminderShown';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } };

/** A short ayah (from surahs 93 to 114) for a Medium salat reminder: the same for a prayer on a given day. */
export function shortAyahFor(date, prayer) {
  let first = 1;
  for (let s = 0; s < 92; s++) first += SURAHS[s][1];
  const count = SURAHS.slice(92).reduce((n, [, a]) => n + a, 0);
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const k = (day * 5 + Math.max(0, PRAYERS.indexOf(prayer))) % count;
  return ayahAt(first + k);
}

export function initReminders({ dayFor, reciteAyah, onAdhkar }) {
  let settings = loadSettings();

  // ---- Settings form ----
  for (const box of document.querySelectorAll('.levels')) {
    const kind = box.dataset.kind;
    box.replaceChildren(...Object.entries(LEVELS).map(([key, l]) => {
      const lab = document.createElement('label');
      if (l.disabled) lab.className = 'disabled';
      const input = Object.assign(document.createElement('input'), { type: 'radio', name: `${kind}Level`, value: key, disabled: Boolean(l.disabled) });
      input.checked = settings[kind].level === key;
      input.onchange = () => { settings[kind].level = key; changed(); };
      const text = document.createElement('span');
      text.append(Object.assign(document.createElement('b'), { textContent: l.label }), ` ${l[kind]}`);
      lab.append(input, text);
      return lab;
    }));
  }
  $('salatPrayers').replaceChildren(...PRAYERS.map((p) => {
    const lab = Object.assign(document.createElement('label'), { className: 'check' });
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: settings.salat.prayers[p] });
    input.onchange = () => { settings.salat.prayers[p] = input.checked; changed(); };
    lab.append(input, ` ${p}`);
    return lab;
  }));
  $('salatOn').checked = settings.salat.on;
  $('salatFollow').checked = settings.salat.followUp;
  $('waterOn').checked = settings.water.on;
  $('waterEvery').value = String(settings.water.everyMin);
  $('waterFrom').value = settings.water.from;
  $('waterTo').value = settings.water.to;
  $('salatOn').onchange = () => { settings.salat.on = $('salatOn').checked; changed(); };
  $('salatFollow').onchange = () => { settings.salat.followUp = $('salatFollow').checked; changed(); };
  $('waterOn').onchange = () => { settings.water.on = $('waterOn').checked; changed(); };
  $('waterEvery').onchange = () => { settings.water.everyMin = Number($('waterEvery').value); changed(); };
  $('waterFrom').onchange = () => { settings.water.from = $('waterFrom').value || '08:00'; changed(); };
  $('waterTo').onchange = () => { settings.water.to = $('waterTo').value || '22:00'; changed(); };
  $('waterGoal').replaceChildren(...GOALS_ML.map((ml) => Object.assign(document.createElement('option'), { value: String(ml), textContent: `${(ml / 1000).toLocaleString()} litres (${ml / GLASS_ML} glasses)` })));
  $('waterGoal').value = String(settings.water.goalMl);
  $('waterGoal').onchange = () => { settings.water.goalMl = Number($('waterGoal').value); changed(); };

  // Adhkar alarm: after Fajr/Asr, at a set time, or off, for each of morning and evening.
  const a = settings.adhkar;
  $('adhkarOn').checked = a.on;
  $('adhkarOn').onchange = () => {
    a.on = $('adhkarOn').checked;
    // Switched on with both set to Off: start from "after Fajr / after Asr".
    if (a.on && a.morning === 'off' && a.evening === 'off') { a.morning = 'prayer'; a.evening = 'prayer'; $('adhkarMorningAt').value = 'prayer'; $('adhkarEveningAt').value = 'prayer'; }
    changed();
  };
  for (const set of ['morning', 'evening']) {
    const cap = set === 'morning' ? 'Morning' : 'Evening';
    const at = $(`adhkar${cap}At`), time = $(`adhkar${cap}Time`);
    at.value = a[set]; time.value = a[`${set}Time`]; time.hidden = a[set] !== 'time';
    at.onchange = () => { a[set] = at.value; time.hidden = at.value !== 'time'; if (at.value !== 'off' && !a.on) { a.on = true; $('adhkarOn').checked = true; } changed(); };
    time.onchange = () => { a[`${set}Time`] = time.value || (set === 'morning' ? '06:00' : '17:00'); changed(); };
  }

  function changed() {
    saveSettings(settings);
    sync();
    renderWater();
    renderClock();
    renderSummary();
  }

  // ---- The list: one row per reminder, each opening its settings in a sheet ----
  function renderSummary() {
    const sum = reminderSummaries(settings);
    for (const [k, id] of [['salat', 'sumSalat'], ['water', 'sumWater'], ['adhkar', 'sumAdhkar']]) {
      $(id).textContent = sum[k].text;
      $(id).closest('.rem-row').classList.toggle('off', !sum[k].on);
    }
    $('adhkarOn').checked = sum.adhkar.on;
  }
  const sheetOf = { salat: 'remSalat', water: 'remWater', adhkar: 'remAdhkar', clock: 'remClock' };
  function openSettings(kind) {
    const el = $(sheetOf[kind] ?? kind);
    if (!el) return;
    el.hidden = false;
    document.body.classList.add('sheet-open');
  }
  function closeSheets() {
    for (const el of document.querySelectorAll('.rem-sheet')) el.hidden = true;
    document.body.classList.remove('sheet-open');
  }
  for (const b of document.querySelectorAll('.rem-open')) b.onclick = () => openSettings(b.dataset.sheet);
  for (const b of document.querySelectorAll('.rem-sheet [data-close]')) b.onclick = closeSheets;
  for (const el of document.querySelectorAll('.rem-sheet')) el.addEventListener('click', (e) => { if (e.target === el) closeSheets(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheets(); });

  // ---- Water today: glasses of about 200 ml against the daily target ----
  const ml = (n) => `${n.toLocaleString()} ml`;
  let lastMl = null;
  function renderWater() {
    const goal = settings.water.goalMl;
    const t = waterToday();
    const plan = waterPlan(settings.water, goal);
    $('waterMl').textContent = t.ml.toLocaleString();
    $('waterGlasses').textContent = t.glasses;
    $('waterGlassesGoal').textContent = plan.glassesForGoal;
    $('waterGoalText').textContent = ml(goal);
    $('waterDate').textContent = new Date().toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    $('waterRing').style.setProperty('--p', Math.min(1, t.ml / goal));
    $('waterRing').classList.toggle('full', t.ml >= goal);
    if (lastMl !== null && reached(lastMl, t.ml, goal)) celebrate(`Water goal reached: ${(goal / 1000).toLocaleString()} litres today!`, 'drop');
    lastMl = t.ml;
    $('waterUndo').disabled = t.glasses === 0;
    $('waterPhotos').replaceChildren(...t.entries.filter((e) => e.photo).map((e) => Object.assign(document.createElement('img'), {
      src: e.photo, alt: `Water at ${new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` })));
    $('waterPlan').textContent = `These times give ${plan.count} reminders a day ≈ ${ml(plan.ml)} (${GLASS_ML} ml each)` +
      (plan.short ? `, ${ml(plan.short)} short of your ${ml(goal)} target: remind more often or for longer.` : `, enough for your ${ml(goal)} target.`);
  }
  $('waterAdd').onclick = () => { logGlass({ via: 'manual' }); renderWater(); };
  $('waterUndo').onclick = () => { undoGlass(); renderWater(); };

  // ---- iPhone Clock alarms for today's Easy reminders (through the user's shortcut) ----
  function renderClock() {
    const alarms = clockAlarms(Date.now(), settings, (d) => dayFor(d) ?? { prayers: [] });
    $('clockList').replaceChildren(...alarms.map((a) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('b'), { textContent: a.time }), ` ${a.label}`);
      return li;
    }));
    $('clockSet').disabled = alarms.length === 0;
    $('clockMsg').textContent = alarms.length ? '' : 'No Easy reminders are left today. Turn on salat, water or adhkar reminders at Easy.';
    $('sumClock').textContent = alarms.length ? `${alarms.length} alarm${alarms.length === 1 ? '' : 's'} ready for today` : 'Today\'s Easy reminders as real alarms';
    return alarms;
  }
  $('clockSet').onclick = () => {
    const alarms = renderClock();
    if (!alarms.length) return;
    $('clockMsg').textContent = `Opening Shortcuts to set ${alarms.length} alarm${alarms.length === 1 ? '' : 's'}… If nothing happens, do the one-time setup below first.`;
    location.href = shortcutUrl(alarms);
  };
  setInterval(() => { if (!document.hidden) { renderWater(); renderClock(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderWater(); renderClock(); } });

  // ---- Schedule and push ----
  queueMicrotask(() => { renderWater(); renderClock(); });
  function schedule(now = Date.now()) {
    const days = (d) => dayFor(d) ?? { prayers: [] };
    const base = buildSchedule(now, settings, days);
    const snoozes = read(SNOOZES, []).filter((r) => r.at > now);
    write(SNOOZES, snoozes);
    return [...base, ...snoozes].sort((a, b) => a.at - b.at);
  }

  async function sync() {
    const needsLocation = (settings.salat.on || (settings.adhkar.on && [settings.adhkar.morning, settings.adhkar.evening].includes('prayer'))) && !dayFor(new Date());
    $('syncNote').textContent = needsLocation ? 'Salat reminders and after-prayer adhkar alarms need your location: set your location on Home first.' : '';
    const r = await syncSchedule(schedule()).catch(() => ({ ok: false }));
    if (r.ok) $('syncNote').textContent = r.next ? `Next reminder at ${new Date(r.next).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'No reminders ahead.';
    renderPushState();
  }

  async function renderPushState() {
    const state = await pushState();
    const text = {
      on: '✓ Notifications are on for this phone.',
      off: 'Notifications are off. Turn them on to get reminders when the app is closed.',
      blocked: 'Notifications are blocked: allow them in Settings › Notifications › Quran Recite.',
      'needs-home-screen': 'To get reminders when the app is closed: tap Share ⬆ in Safari → “Add to Home Screen”, open Quran Recite from your Home Screen, then turn notifications on here.',
      unsupported: 'This browser cannot show notifications; reminders show while the app is open.',
      'not-configured': 'Reminder notifications are not set up on this site yet; reminders show while the app is open.',
    }[state];
    $('pushState').textContent = text;
    $('enablePush').hidden = state !== 'off';
  }

  $('enablePush').onclick = async () => {
    $('enablePush').disabled = true;
    try { await enablePush(); await sync(); } catch (e) { $('pushState').textContent = e.message; }
    $('enablePush').disabled = false;
  };

  // ---- The reminder screen ----
  function actionButton(label, onClick, primary = false, iconName = '') {
    const b = Object.assign(document.createElement('button'), { textContent: label });
    if (iconName) setIcon(b, iconName, label);
    if (primary) b.className = 'primary';
    b.onclick = onClick;
    return b;
  }

  // While a reminder is on screen it rings, like an alarm, until it is answered (snooze, off, done, or the photo).
  let ringing = null;
  function startRinging() {
    stopRinging();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume?.().catch(() => {});
      const beep = () => {
        for (const [k, f] of [[0, 880], [0.18, 660], [0.36, 880]]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = f; o.type = 'sine';
          g.gain.setValueAtTime(0.0001, ctx.currentTime + k);
          g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + k + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + k + 0.16);
          o.connect(g).connect(ctx.destination);
          o.start(ctx.currentTime + k); o.stop(ctx.currentTime + k + 0.17);
        }
        navigator.vibrate?.([200, 100, 200]);
      };
      beep();
      ringing = { ctx, timer: setInterval(beep, 1600) };
    } catch { /* no sound: the screen still shows */ }
  }
  function stopRinging() {
    if (!ringing) return;
    clearInterval(ringing.timer);
    ringing.ctx.close?.().catch(() => {});
    ringing = null;
    navigator.vibrate?.(0);
  }
  // Ringing needs a tap first on iPhone: the first tap on the reminder screen starts it if it could not start alone.
  $('reminder').addEventListener('pointerdown', () => { if (ringing?.ctx.state === 'suspended') ringing.ctx.resume().catch(() => {}); });

  let photoThumb = null;
  function close() {
    stopRinging();
    photoThumb = null;
    $('reminder').hidden = true;
    $('remTask').replaceChildren();
  }

  function snooze(r) {
    const mins = SNOOZE_MIN[r.kind];
    const at = Date.now() + mins * 60000;
    write(SNOOZES, [...read(SNOOZES, []), { ...r, at, tag: `${r.tag}-snooze-${at}`, title: r.kind === 'water' ? 'Drink some water 💧 (snoozed)' : `${r.title} (snoozed)` }]);
    close();
    sync();
  }

  function offUntilNextSalat(r) {
    const days = (d) => dayFor(d) ?? { prayers: [] };
    settings.pausedUntil = { ...settings.pausedUntil, [r.kind]: dayFor(new Date()) ? nextSalatStart(Date.now(), days) : Date.now() + 3 * 3600000 };
    write(SNOOZES, read(SNOOZES, []).filter((x) => x.kind !== r.kind));
    saveSettings(settings);
    close();
    sync();
  }

  function renderActions(r, taskDone) {
    const actions = allowedActions(r.kind, r.level, taskDone);
    const out = [];
    if (actions.includes('snooze')) out.push(actionButton(`Snooze ${SNOOZE_MIN[r.kind]} minutes`, () => snooze(r)));
    if (actions.includes('off')) out.push(actionButton('Turn off until the next salat', () => offUntilNextSalat(r)));
    if (actions.includes('done')) out.push(actionButton(r.kind === 'water' ? `I drank water (+${GLASS_ML} ml)` : 'I have prayed', () => {
      if (r.kind === 'salat') return offUntilNextSalat(r);
      logGlass({ via: 'reminder' }); renderWater(); close();
    }, true, 'check'));
    if (actions.includes('upload')) out.push(actionButton(`Upload and stop alarm (+${GLASS_ML} ml)`, () => {
      logGlass({ via: 'photo', photo: photoThumb }); renderWater(); close();
    }, true, 'check'));
    $('remActions').replaceChildren(...out);
  }

  async function open(r) {
    $('remKind').textContent = `${r.kind === 'water' ? 'Water' : 'Salat'} reminder · ${LEVELS[r.level]?.label ?? 'Easy'}`;
    $('remTitle').textContent = r.title;
    $('remBody').textContent = r.body ?? '';
    $('remTask').replaceChildren();
    $('reminder').hidden = false;
    photoThumb = null;
    startRinging();
    renderActions(r, false);
    if (r.level === 'hard') {
      $('remTask').append(Object.assign(document.createElement('p'), { className: 'note', textContent: 'Hard (custom) reminders are coming in a later update.' }));
    } else if (r.level === 'medium' && r.kind === 'salat') {
      const { surah, ayah } = shortAyahFor(new Date(), r.prayer);
      const intro = Object.assign(document.createElement('p'), { textContent: `Recite this ayah (${SURAHS[surah - 1][0]} ${surah}:${ayah}) to snooze or turn off the reminder:` });
      const text = Object.assign(document.createElement('p'), { className: 'task-ayah', lang: 'ar', dir: 'rtl', textContent: '…' });
      const heard = Object.assign(document.createElement('p'), { className: 'task-heard' });
      const btn = actionButton('Recite it', async () => {
        btn.disabled = true;
        heard.textContent = 'Listening… recite, then pause.';
        const said = (await reciteAyah(surah, ayah)) ?? '';
        const recited = said.split(' ').filter(Boolean).length >= 4;
        heard.textContent = recited ? '✓ Recited. You can snooze or turn off the reminder now.' : 'Nothing clear was heard. Tap Recite it and try again.';
        btn.disabled = false;
        if (recited) renderActions(r, true);
      }, true, 'mic');
      $('remTask').append(intro, text, btn, heard);
      ayahText(surah, ayah).then((t) => { text.textContent = t.arabic; }).catch(() => { text.textContent = `${SURAHS[surah - 1][0]} ${surah}:${ayah}`; });
    } else if (r.level === 'medium' && r.kind === 'water') {
      const intro = Object.assign(document.createElement('p'), { textContent: `Take a photo of yourself drinking water, then upload it: that stops the alarm and adds ${GLASS_ML} ml to today. The photo goes to your water log on this phone only, never to a server.` });
      const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
      input.setAttribute('capture', 'user');
      const img = Object.assign(document.createElement('img'), { className: 'task-photo', alt: 'Your photo', hidden: true });
      const btn = actionButton('Take a photo', () => input.click(), true, 'camera');
      input.onchange = () => {
        const f = input.files?.[0];
        if (!f || !f.type.startsWith('image/')) return;
        img.src = URL.createObjectURL(f);
        img.hidden = false;
        img.onload = () => {
          // A small copy for the water log; the full photo is not kept.
          const c = document.createElement('canvas');
          const k = 160 / Math.max(img.naturalWidth, img.naturalHeight);
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          photoThumb = c.toDataURL('image/jpeg', 0.7);
          setTimeout(() => URL.revokeObjectURL(img.src), 1000);
          renderActions(r, true);
        };
        setIcon(btn, 'camera', 'Retake photo');
        btn.className = '';
      };
      $('remTask').append(intro, btn, input, img);
    }
  }

  $('testReminder').onclick = () => {
    const kind = settings.water.on && !settings.salat.on ? 'water' : 'salat';
    const s = settings[kind];
    open(kind === 'salat'
      ? { kind, level: s.level, prayer: 'Asr', tag: 'test', title: 'Time for Asr (test)', body: 'This is how a salat reminder looks.' }
      : { kind, level: s.level, tag: 'test', title: 'Drink some water 💧 (test)', body: 'This is how a water reminder looks.' });
  };

  // While the app is open: show a reminder when it comes due (each once).
  function tick() {
    if (document.hidden || !$('reminder').hidden || !$('adhkarSheet').hidden) return;
    const now = Date.now();
    const shown = read(SHOWN, []);
    const due = schedule(now - 60000).find((r) => r.at <= now && r.at > now - 60000 && !shown.includes(`${r.tag}@${r.at}`));
    if (!due) return;
    write(SHOWN, [...shown.slice(-50), `${due.tag}@${due.at}`]);
    if (due.kind === 'adhkar') onAdhkar?.(due.set); else open(due);
  }
  setInterval(tick, 15000);

  // Opened from a notification: ?reminder=salat&level=medium&prayer=Asr&tag=...
  const q = new URLSearchParams(location.search);
  if (q.get('reminder')) {
    const kind = q.get('reminder') === 'water' ? 'water' : 'salat';
    const prayer = q.get('prayer') || undefined;
    open({ kind, level: ['easy', 'medium', 'hard'].includes(q.get('level')) ? q.get('level') : 'easy', prayer, tag: q.get('tag') || kind,
      title: kind === 'water' ? 'Drink some water 💧' : `Time for ${prayer ?? 'salat'}`, body: '' });
    history.replaceState(null, '', location.pathname);
  }

  // ---- Wallpaper ----
  const wallUrl = new URL(`${import.meta.env.BASE_URL}wallpaper/today.png`, location.origin).href;
  $('wallUrl').textContent = wallUrl;
  let wallCanvas = null;
  async function renderPreview() {
    const { surah, ayah } = dailyAyah();
    const t = await ayahText(surah, ayah);
    const ratio = window.devicePixelRatio || 2;
    const w = Math.round(screen.width * ratio), h = Math.round(screen.height * ratio);
    wallCanvas = await drawWallpaper(document.createElement('canvas'), { ...t, ref: `${SURAHS[surah - 1][0]} ${surah}:${ayah}` }, w, h);
    const p = $('wallPreview');
    p.width = Math.round(w / 4); p.height = Math.round(h / 4);
    p.getContext('2d').drawImage(wallCanvas, 0, 0, p.width, p.height);
  }
  $('shareWallpaper').onclick = async () => {
    if (!wallCanvas) await renderPreview();
    const { surah, ayah } = dailyAyah();
    const r = await shareWallpaper(await canvasBlob(wallCanvas), `${SURAHS[surah - 1][0]} ${surah}:${ayah}`);
    $('wallMsg').textContent = r === 'copied' ? '✓ Image saved and its message copied: paste it with the image to share.' : '';
  };
  $('saveWallpaper').onclick = async () => {
    if (!wallCanvas) await renderPreview();
    const file = new File([await canvasBlob(wallCanvas)], 'daily-ayah-wallpaper.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Daily Ayah wallpaper' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  renderPreview().catch(() => {});

  registerWorker();
  renderPushState();
  sync();
  renderSummary();
  /** Turns reminders on or off from first-run setup: { salat, water, adhkar } booleans. */
  function apply(on) {
    settings.salat.on = Boolean(on.salat); $('salatOn').checked = settings.salat.on;
    settings.water.on = Boolean(on.water); $('waterOn').checked = settings.water.on;
    a.on = Boolean(on.adhkar);
    if (a.on && a.morning === 'off' && a.evening === 'off') { a.morning = 'prayer'; a.evening = 'prayer'; }
    $('adhkarMorningAt').value = a.morning; $('adhkarEveningAt').value = a.evening;
    changed();
  }

  return { sync, open, renderWater, openSettings, apply, pushState };
}

export const isIPhone = isIOS;
