// The Home dashboard: a greeting with today's dates, the next prayer with a live countdown, "continue reciting",
// and what is due today (adhkar, revision, the daily goal, water), each one tap away. Below it sit the full cards.
import { prayerNow, countdown, hijriDate, dueToday, continueAt } from './home.js';
import { setForNow } from './adhkar.js';
import { loadSettings } from './reminders.js';
import { today as waterToday, logGlass, DEFAULT_GOAL_ML } from './water.js';
import { SURAHS } from './quran.js';
import { cachedProfile, signedIn } from './account.js';
import { icon, setIcon } from './icons.js';
import { scrollBehavior } from './motion.js';

const $ = (id) => document.getElementById(id);
const time = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const dateKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/**
 * dayFor(date): prayer day or null. practice, review: the progress and revision stores. goal(): the daily goal.
 * open(id): act on a due item ('adhkar', 'review', 'goal', 'water'); recite(surah, ayah): open Recite there;
 * onWater(): after a glass is added here.
 */
export function initHome({ dayFor, practice, review, goal, open, recite, onWater, onLocation }) {
  function renderPrayer() {
    const now = Date.now();
    const p = prayerNow(now, dayFor);
    $('dashPrayer').classList.toggle('no-location', !p);
    if (!p?.next) {
      $('dashPrayerLabel').textContent = 'Prayer times';
      $('dashPrayerName').textContent = 'Set your location';
      $('dashPrayerTime').textContent = '';
      $('dashPrayerCount').textContent = 'to see the next prayer and its countdown';
      $('dashPrayerNow').textContent = '';
      return;
    }
    $('dashPrayerLabel').textContent = 'Next prayer';
    $('dashPrayerName').textContent = p.next.name;
    $('dashPrayerTime').textContent = time(p.next.start);
    $('dashPrayerCount').textContent = countdown(p.next.start - now);
    $('dashPrayerNow').textContent = p.current ? `${p.current.name} time ends at ${time(p.current.end)}` : '';
  }

  function render() {
    const now = new Date();
    const name = signedIn() ? cachedProfile()?.name : '';
    $('dashHello').textContent = `Assalamu alaikum${name ? `, ${name.split(' ')[0]}` : ''}`;
    $('dashDate').textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    const h = hijriDate(now);
    $('dashHijri').textContent = h ? ` · ${h}` : '';
    renderPrayer();

    const summary = practice.summary();
    const c = continueAt({ surah: read('surah', 1), ayah: read('ayah', 1) }, summary.streak > 0 || summary.clear > 0 || read('progress', null)?.days?.length > 0);
    $('dashContinueLabel').textContent = c.label;
    $('dashContinueRef').textContent = `${SURAHS[c.surah - 1][0]} · ${c.surah}:${c.ayah}`;
    $('dashContinue').onclick = () => recite(c.surah, c.ayah);

    const set = setForNow(now.getTime(), dayFor(now));
    const settings = loadSettings();
    const water = waterToday();
    // Adhkar have their own page (More → Adhkar), so Home does not list them.
    const items = dueToday({
      adhkarSet: set, adhkarDone: Boolean(read('adhkarDone', {})[`${dateKey(now)}-${set}`]),
      waterMl: water.ml, waterGoalMl: settings.water.goalMl || DEFAULT_GOAL_ML, waterOn: settings.water.on,
      reviewDue: review.due().length, takesToday: summary.today, goal: goal(),
    }).filter((it) => it.id !== 'adhkar');
    // Everything open is done: say so, warmly, above the list.
    const allDone = items.length > 0 && items.every((it) => it.done);
    $('dashAllDone').hidden = !allDone;
    $('dashDue').replaceChildren(...items.map((it) => {
      const li = document.createElement('li');
      li.className = it.done ? 'done' : '';
      const b = document.createElement('button');
      b.className = 'due-row';
      b.innerHTML = `<span class="due-icon">${icon(it.done ? 'check' : it.icon)}</span><span class="due-text"><b></b><small></small></span>${it.progress !== undefined ? '<span class="due-bar"><i></i></span>' : ''}${icon('right')}`;
      b.querySelector('b').textContent = it.title;
      b.querySelector('small').textContent = it.detail;
      if (it.progress !== undefined) b.querySelector('.due-bar i').style.width = `${it.progress * 100}%`;
      b.onclick = () => open(it.id, set);
      li.append(b);
      if (it.id === 'water' && !it.done) {
        const add = document.createElement('button');
        add.className = 'due-add';
        setIcon(add, 'plus', '200 ml');
        add.setAttribute('aria-label', 'Add a glass of water (200 ml)');
        add.onclick = () => { logGlass({ via: 'home' }); navigator.vibrate?.(15); render(); onWater?.(); };
        li.append(add);
      }
      return li;
    }));
  }

  $('dashPrayer').onclick = () => { if ($('dashPrayer').classList.contains('no-location')) onLocation(); else $('prayerCard').scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); };
  setInterval(renderPrayer, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
  render();
  return { render };
}
