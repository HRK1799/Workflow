// The Home dashboard, kept short: a greeting with today's dates, the next prayer with a live countdown (tap: the
// prayer times), "continue reciting", and today at a glance: the streak, recitation against the daily goal, ayat to
// revise and water, each one tap from where it is worked on.
import { prayerNow, countdown, hijriDate, continueAt } from './home.js';
import { loadSettings } from './reminders.js';
import { today as waterToday, logGlass, DEFAULT_GOAL_ML } from './water.js';
import { SURAHS } from './quran.js';
import { cachedProfile, signedIn } from './account.js';
import { icon, setIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const time = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

/**
 * dayFor(date): prayer day or null. practice, review: the progress and revision stores. goal(): the daily goal.
 * open(id): act on a due item ('adhkar', 'review', 'goal', 'water'); recite(surah, ayah): open Recite there;
 * onWater(): after a glass is added here.
 */
export function initHome({ dayFor, practice, review, goal, open, recite, onWater, onLocation, onPrayer }) {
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

    // Today at a glance: four facts, each one tap from where it is worked on.
    const settings = loadSettings();
    const water = waterToday();
    const g = goal(), due = review.due().length;
    const waterGoal = settings.water.goalMl || DEFAULT_GOAL_ML;
    const litres = (ml) => (ml / 1000).toLocaleString('en', { maximumFractionDigits: 1 });
    const facts = [
      { id: 'streak', icon: 'flame', value: String(summary.streak), label: summary.streak === 1 ? 'day streak' : 'day streak', tone: 'peach', done: summary.streak > 0 },
      { id: 'goal', icon: 'mic', value: g ? `${Math.min(summary.today, g)}/${g}` : String(summary.today), label: 'recited today', tone: 'sea',
        progress: g ? Math.min(1, summary.today / g) : undefined, done: g ? summary.today >= g : summary.today > 0 },
      { id: 'review', icon: 'repeat', value: String(due), label: due === 1 ? 'ayah to revise' : 'ayat to revise', tone: 'violet', done: due === 0 },
      { id: 'water', icon: 'drop', value: `${litres(water.ml)}`, unit: `/ ${litres(waterGoal)} L`, label: 'water', tone: 'blue',
        progress: Math.min(1, water.ml / waterGoal), done: water.ml >= waterGoal, add: true },
    ];
    $('dashAllDone').hidden = !(facts[1].done && facts[2].done && (facts[3].done || !settings.water.on));
    $('dashFacts').replaceChildren(...facts.map((f) => {
      const tile = document.createElement('div');
      tile.className = `fact-tile tone-${f.tone}${f.done ? ' is-done' : ''}`;
      const b = document.createElement('button');
      b.className = 'fact-main';
      b.innerHTML = `<span class="fact-ic">${icon(f.done && f.id !== 'streak' ? 'check' : f.icon)}</span><span class="fact-val"><b></b><small></small></span><span class="fact-label"></span>${f.progress !== undefined ? '<span class="fact-bar"><i></i></span>' : ''}`;
      b.querySelector('b').textContent = f.value;
      b.querySelector('small').textContent = f.unit || '';
      b.querySelector('.fact-label').textContent = f.label;
      if (f.progress !== undefined) b.querySelector('.fact-bar i').style.width = `${f.progress * 100}%`;
      b.setAttribute('aria-label', `${f.value}${f.unit ? ` ${f.unit}` : ''} ${f.label}`);
      b.onclick = () => open(f.id === 'streak' ? 'goal' : f.id);
      tile.append(b);
      if (f.add && !f.done) {
        const add = document.createElement('button');
        add.className = 'fact-add icon-only';
        setIcon(add, 'plus');
        add.setAttribute('aria-label', 'Add a glass of water (200 ml)');
        add.onclick = () => { logGlass({ via: 'home' }); navigator.vibrate?.(15); render(); onWater?.(); };
        tile.append(add);
      }
      return tile;
    }));
  }

  $('dashPrayer').onclick = () => { if ($('dashPrayer').classList.contains('no-location')) onLocation(); else onPrayer(); };
  setInterval(renderPrayer, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
  render();
  return { render };
}
