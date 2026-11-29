// Reminders (salat and water, at three levels) and the Daily Ayah wallpaper card.
// Easy: snooze or turn off until the next salat. Medium: salat, recite the ayah shown first; water, take a photo
// while drinking first (the photo stays on the phone and is never uploaded). Hard: custom, coming later.
import { LEVELS, PRAYERS, SNOOZE_MIN, loadSettings, saveSettings, buildSchedule, nextSalatStart, allowedActions } from './reminders.js';
import { pushState, enablePush, syncSchedule, registerWorker, isIOS } from './push.js';
import { ayahAt } from './daily.js';
import { SURAHS } from './quran.js';
import { ayahText } from './ayahtext.js';
import { dailyAyah } from './daily.js';
import { drawWallpaper, canvasBlob } from './wallpaper.js';
import { shareWallpaper } from './share.js';
import { setIcon } from './icons.js';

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
  // Adhkar alarm: after Fajr/Asr, at a set time, or off, for each of morning and evening.
  const a = settings.adhkar;
  $('adhkarOn').checked = a.on;
  $('adhkarOn').onchange = () => { a.on = $('adhkarOn').checked; changed(); };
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
  }

  // ---- Schedule and push ----
  function schedule(now = Date.now()) {
    const days = (d) => dayFor(d) ?? { prayers: [] };
    const base = buildSchedule(now, settings, days);
    const snoozes = read(SNOOZES, []).filter((r) => r.at > now);
    write(SNOOZES, snoozes);
    return [...base, ...snoozes].sort((a, b) => a.at - b.at);
  }

  async function sync() {
    const needsLocation = (settings.salat.on || (settings.adhkar.on && [settings.adhkar.morning, settings.adhkar.evening].includes('prayer'))) && !dayFor(new Date());
    $('syncNote').textContent = needsLocation ? 'Salat reminders and after-prayer adhkar alarms need your location: tap “Use my location” above.' : '';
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

  function close() {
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
    if (actions.includes('done')) out.push(actionButton(r.kind === 'water' ? 'I drank water' : 'I have prayed', () => (r.kind === 'salat' ? offUntilNextSalat(r) : close()), true, 'check'));
    $('remActions').replaceChildren(...out);
  }

  async function open(r) {
    $('remKind').textContent = `${r.kind === 'water' ? 'Water' : 'Salat'} reminder · ${LEVELS[r.level]?.label ?? 'Easy'}`;
    $('remTitle').textContent = r.title;
    $('remBody').textContent = r.body ?? '';
    $('remTask').replaceChildren();
    $('reminder').hidden = false;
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
      const intro = Object.assign(document.createElement('p'), { textContent: 'Take a photo while drinking water to dismiss the reminder. The photo stays on this phone and is not saved or uploaded.' });
      const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
      input.setAttribute('capture', 'user');
      const img = Object.assign(document.createElement('img'), { className: 'task-photo', alt: 'Your photo', hidden: true });
      const btn = actionButton('Take a photo', () => input.click(), true, 'camera');
      input.onchange = () => {
        const f = input.files?.[0];
        if (!f || !f.type.startsWith('image/')) return;
        img.src = URL.createObjectURL(f);
        img.hidden = false;
        img.onload = () => setTimeout(() => URL.revokeObjectURL(img.src), 1000);
        setIcon(btn, 'check', 'Photo taken');
        renderActions(r, true);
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
  return { sync, open };
}

export const isIPhone = isIOS;
