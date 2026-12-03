// First-run setup: three short, skippable steps (what you want help with and a daily goal → your location for
// prayer times → reminders), each explaining why before the phone asks for a permission, and only on a tap.
import { FOCUS, GOALS, STEPS, loadSetup, saveSetup, shouldOffer, toggleFocus, suggestedReminders, suggestedGoal, goalLabel, landingTab } from './setup.js';
import { requestLocation, savedLocation } from './location.js';
import { prayerNow } from './home.js';
import { enablePush, pushState } from './push.js';
import { icon, setIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const time = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * returning: this phone used the app before setup existed (never offered then). reminders: the reminders view
 * ({ apply, sync }). dayFor(date): prayer day or null. showTab(id). onGoal(): after the daily goal changes.
 */
export function initSetup({ returning, reminders, dayFor, showTab, onGoal }) {
  let s = loadSetup();
  if (!returning && !localStorage.getItem('setup')) saveSetup(s); // marks this phone as new to the app
  let step = 0;
  let goalTouched = s.dailyGoal !== 0;
  let rem = suggestedReminders(s.focus);
  const remTouched = { value: false };
  let remApplied = false;
  const sections = [...document.querySelectorAll('#setup [data-step]')];

  const offer = () => shouldOffer(s, returning);
  function renderEntryPoints() {
    $('setupCard').hidden = !offer();
    $('heroSetup').hidden = !offer();
    $('heroStart').hidden = offer();
  }

  // ---- Step 1: focus and daily goal ----
  function renderGoalStep() {
    $('setupFocus').replaceChildren(...FOCUS.map((f) => {
      const b = document.createElement('button');
      b.className = 'focus-card';
      b.setAttribute('role', 'checkbox');
      b.setAttribute('aria-checked', String(s.focus.includes(f.id)));
      b.innerHTML = `<span class="focus-icon">${icon(f.icon)}</span><b></b><small></small><span class="focus-tick">${icon('check')}</span>`;
      b.querySelector('b').textContent = f.title;
      b.querySelector('small').textContent = f.text;
      b.onclick = () => {
        s = toggleFocus(s, f.id);
        if (!goalTouched) s.dailyGoal = suggestedGoal(s.focus);
        if (!remTouched.value) rem = suggestedReminders(s.focus);
        renderGoalStep();
      };
      return b;
    }));
    $('setupGoal').replaceChildren(...GOALS.map((n) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(s.dailyGoal === n));
      b.textContent = n ? String(n) : 'None';
      b.setAttribute('aria-label', goalLabel(n));
      b.onclick = () => { s.dailyGoal = n; goalTouched = true; renderGoalStep(); };
      return b;
    }));
    $('setupGoalLabel').textContent = goalLabel(s.dailyGoal);
  }

  // ---- Step 2: location ----
  function renderLocationStep() {
    const loc = savedLocation();
    const p = loc ? prayerNow(Date.now(), dayFor) : null;
    $('setupLocMsg').textContent = loc ? `✓ Location set.${p?.next ? ` Next prayer: ${p.next.name} at ${time(p.next.start)}.` : ''}` : '';
    $('setupLocMsg').classList.toggle('ok', Boolean(loc));
    $('setupLocate').hidden = Boolean(loc);
    if (loc) setIcon($('setupLocLater'), 'right', 'Continue'); else $('setupLocLater').textContent = 'Not now';
    $('setupLocLater').classList.toggle('primary', Boolean(loc));
  }
  $('setupLocate').onclick = async () => {
    const b = $('setupLocate');
    b.disabled = true;
    setIcon(b, 'pin', 'Finding you…');
    try { await requestLocation(); } catch (e) { $('setupLocMsg').textContent = e.message; $('setupLocMsg').classList.remove('ok'); }
    b.disabled = false;
    setIcon(b, 'pin', 'Use my location');
    if (savedLocation()) renderLocationStep();
  };

  // ---- Step 3: reminders ----
  const REM = [['salat', 'setupSalat'], ['adhkar', 'setupAdhkar'], ['water', 'setupWater']];
  function renderRemindersStep() {
    for (const [k, id] of REM) $(id).checked = rem[k];
    const any = REM.some(([k]) => rem[k]);
    setIcon($('setupRemOn'), any ? 'bell' : 'right', any ? 'Turn on reminders' : 'Continue');
    $('setupRemLater').hidden = !any;
    $('setupRemOn').onclick = turnOn;
    $('setupRemMsg').textContent = rem.salat && !savedLocation() ? 'Salat reminders start once your location is set (Home › Prayer times).' : '';
    $('setupRemMsg').classList.remove('ok');
  }
  for (const [k, id] of REM) $(id).onchange = () => { rem[k] = $(id).checked; remTouched.value = true; renderRemindersStep(); };
  async function turnOn() {
    const any = REM.some(([k]) => rem[k]);
    if (!any) { go(step + 1); return; }
    const b = $('setupRemOn');
    b.disabled = true;
    reminders.apply(rem);
    remApplied = true;
    let state = await pushState().catch(() => 'unsupported');
    let message = '';
    if (state === 'off') {
      // The phone's own question comes now, right after the learner chose what they want.
      try { await enablePush(); await reminders.sync(); state = 'on'; } catch (e) { message = e.message; }
    }
    b.disabled = false;
    if (state === 'needs-home-screen') {
      message = 'Reminders are on. To get them when the app is closed: tap Share ⬆ in Safari → “Add to Home Screen”, open Quran Recite from there, and turn notifications on in Reminders.';
    } else if (state === 'blocked') {
      message = 'Reminders are on, but notifications are blocked: allow them in Settings › Notifications › Quran Recite.';
    } else if (state === 'unsupported' || state === 'not-configured') {
      message = 'Reminders are on. This browser shows them while the app is open.';
    }
    if (state === 'on') { go(step + 1); return; }
    $('setupRemMsg').textContent = message;
    $('setupRemMsg').classList.add('ok');
    setIcon($('setupRemOn'), 'right', 'Continue');
    $('setupRemOn').onclick = () => go(step + 1);
    $('setupRemLater').hidden = true;
  }

  // ---- Done ----
  async function renderDone() {
    const loc = savedLocation();
    const on = REM.filter(([k]) => rem[k]).map(([k]) => k);
    const state = await pushState().catch(() => '');
    const applied = remApplied && on.length > 0;
    const lines = [
      ['target', `Daily goal: ${goalLabel(s.dailyGoal).toLowerCase()}`],
      ['pin', loc ? 'Prayer times for your location' : 'Location not set: you can set it on Home'],
      ['bell', applied ? `Reminders: ${on.join(', ')}${state === 'on' ? ', with notifications' : ''}` : 'No reminders: you can turn them on in Reminders'],
    ];
    $('setupSummary').replaceChildren(...lines.map(([i, t]) => {
      const li = document.createElement('li');
      li.innerHTML = icon(i);
      li.append(t);
      return li;
    }));
    setIcon($('setupFinish'), landingTab(s.focus) === 'recite' ? 'mic' : 'home', landingTab(s.focus) === 'recite' ? 'Start reciting' : 'Go to Home');
  }

  // ---- Navigation ----
  function go(i) {
    step = Math.max(0, Math.min(i, STEPS.length));
    sections.forEach((el, k) => { el.hidden = k !== step; });
    const done = step === STEPS.length;
    $('setupBack').style.visibility = step > 0 && !done ? 'visible' : 'hidden';
    $('setupSkip').style.visibility = done ? 'hidden' : 'visible';
    $('setupStep').textContent = done ? 'All done' : `Step ${step + 1} of ${STEPS.length}`;
    [...$('setupDots').children].forEach((d, k) => d.classList.toggle('on', k <= step));
    if (STEPS[step] === 'goal') renderGoalStep();
    if (STEPS[step] === 'location') renderLocationStep();
    if (STEPS[step] === 'reminders') renderRemindersStep();
    if (done) renderDone();
    saveSetup(s); onGoal?.();
    sections[step].querySelector('h2')?.focus();
  }
  function open() {
    s = loadSetup();
    goalTouched = s.dailyGoal !== 0;
    if (!remTouched.value) rem = suggestedReminders(s.focus);
    $('setup').hidden = false;
    document.body.classList.add('sheet-open');
    go(0);
  }
  function close() {
    $('setup').hidden = true;
    document.body.classList.remove('sheet-open');
    renderEntryPoints();
  }
  for (const b of document.querySelectorAll('#setup [data-next]')) b.onclick = () => go(step + 1);
  $('setupBack').onclick = () => go(step - 1);
  $('setupSkip').onclick = () => { s.dismissed = !s.done; saveSetup(s); close(); };
  $('setupFinish').onclick = () => {
    s.done = true; s.dismissed = false; saveSetup(s); onGoal?.();
    close();
    showTab(landingTab(s.focus));
  };
  $('setupCardDismiss').onclick = () => { s.dismissed = true; saveSetup(s); renderEntryPoints(); };
  for (const b of document.querySelectorAll('[data-setup]')) b.onclick = open;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('setup').hidden) $('setupSkip').click(); });

  renderEntryPoints();
  return { open, goal: () => loadSetup().dailyGoal };
}
