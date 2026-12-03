// Reminder settings and schedule, worked out on the phone. The push server receives only the times and texts of the
// next reminders, never the location (prayer times are computed here from it).
import { ADHKAR_DEFAULTS, adhkarAlarms, SETS } from './adhkar.js';
export const LEVELS = {
  easy: { label: 'Easy', salat: 'Snooze or turn off until the next salat', water: 'Snooze, or tap “I drank water”; can also ring in the iPhone Clock app' },
  medium: { label: 'Medium', salat: 'Recite the ayah shown before you can snooze or turn it off', water: 'Take a photo while drinking and upload it to stop the alarm' },
  hard: { label: 'Hard', salat: 'Custom: coming in a later update', water: 'Custom: coming in a later update', disabled: true },
};
export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const SNOOZE_MIN = { salat: 10, water: 15 };

export const DEFAULTS = {
  salat: { on: false, level: 'easy', prayers: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true }, followUp: true },
  water: { on: false, level: 'easy', everyMin: 120, from: '08:00', to: '22:00', goalMl: 2000 },
  adhkar: ADHKAR_DEFAULTS,
};

export function loadSettings(storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage.getItem('reminders') ?? 'null'); } catch { /* defaults */ }
  return {
    salat: { ...DEFAULTS.salat, ...(s?.salat ?? {}), prayers: { ...DEFAULTS.salat.prayers, ...(s?.salat?.prayers ?? {}) } },
    water: { ...DEFAULTS.water, ...(s?.water ?? {}) },
    adhkar: { ...DEFAULTS.adhkar, ...(s?.adhkar ?? {}) },
    pausedUntil: s?.pausedUntil ?? {},
  };
}
export function saveSettings(settings, storage = globalThis.localStorage) {
  try { storage.setItem('reminders', JSON.stringify(settings)); } catch { /* this visit only */ }
}

const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const clock = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * The reminders from `now` for `hours` ahead: [{ at (ms), kind: 'salat'|'water', prayer?, title, body, level, tag }].
 * days(date) gives that date's prayerDay (start and end of each prayer); paused: { salat?: ms, water?: ms }.
 */
export function buildSchedule(now, settings, days, hours = 48) {
  const until = now + hours * 3600000;
  const out = [];
  const start = new Date(now);
  const dates = [-1, 0, 1, 2, 3].map((k) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k));
  const prayers = dates.flatMap((d) => days(d).prayers);
  if (settings.salat.on) {
    for (const p of prayers) {
      if (!settings.salat.prayers[p.name]) continue;
      const s = p.start.getTime(), e = p.end.getTime();
      if (s > now && s <= until) {
        out.push({ at: s, kind: 'salat', prayer: p.name, level: settings.salat.level, tag: `salat-${p.name}-${s}`,
          title: `Time for ${p.name}`, body: `${p.name} has begun. It lasts until ${clock(p.end)}.` });
      }
      const f = e - 30 * 60000;
      if (settings.salat.followUp && f > s && f > now && f <= until) {
        out.push({ at: f, kind: 'salat', prayer: p.name, level: settings.salat.level, tag: `salat-${p.name}-${s}`,
          title: `${p.name} ends in 30 minutes`, body: `If you have not prayed ${p.name} yet, there is still time.` });
      }
    }
  }
  if (settings.water.on) {
    const from = hm(settings.water.from), to = hm(settings.water.to);
    for (const d of dates) {
      for (let m = from; m <= to; m += settings.water.everyMin) {
        const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m).getTime();
        if (at > now && at <= until) out.push({ at, kind: 'water', level: settings.water.level, tag: `water-${at}`, title: 'Drink some water 💧', body: 'A glass of water now keeps you going.' });
      }
    }
  }
  if (settings.adhkar?.on) {
    for (const d of dates) {
      for (const { set, at } of adhkarAlarms(d, settings.adhkar, days(d))) {
        if (at > now && at <= until) {
          out.push({ at, kind: 'adhkar', set, level: 'easy', tag: `adhkar-${set}-${at}`, title: SETS[set].title,
            body: `Time for your ${set} adhkar. Tap to listen and recite along.` });
        }
      }
    }
  }
  const paused = settings.pausedUntil ?? {};
  return out.filter((r) => !(paused[r.kind] && r.at < paused[r.kind])).sort((a, b) => a.at - b.at);
}

/** The start of the next salat after `now` (for "off until the next salat"). */
export function nextSalatStart(now, days) {
  const d = new Date(now);
  for (const k of [0, 1, 2]) {
    const day = days(new Date(d.getFullYear(), d.getMonth(), d.getDate() + k));
    const p = day.prayers.find((x) => x.start.getTime() > now);
    if (p) return p.start.getTime();
  }
  return now + 6 * 3600000;
}

/** What the reminder screen lets the learner do at a level, before and after the task. */
export function allowedActions(kind, level, taskDone = false) {
  // Medium water: the photo taken while drinking is submitted, and that stops the alarm (no snooze).
  if (level === 'medium' && kind === 'water') return taskDone ? ['upload'] : ['photo'];
  if (level === 'easy' || taskDone) return ['snooze', 'off', 'done'];
  if (level === 'medium') return [kind === 'salat' ? 'recite' : 'photo'];
  return ['done'];
}

const pad = (n) => String(n).padStart(2, '0');

/**
 * The Easy reminders still ahead today, for the iPhone Clock app: [{ time: 'HH:MM', label }]. Only Easy ones,
 * since a Clock alarm can always be stopped; Medium ones need the app (an ayah to recite, a photo to take).
 */
export function clockAlarms(now, settings, days) {
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  const hours = (end.getTime() - now) / 3600000;
  const easy = (r) => r.kind === 'adhkar' || r.level === 'easy';
  const seen = new Set();
  return buildSchedule(now, settings, days, hours)
    .filter((r) => easy(r) && !/ends in/.test(r.title))
    .map((r) => { const d = new Date(r.at); return { time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, label: r.title.replace(/ 💧/u, '') }; })
    .filter((a) => !seen.has(a.time) && seen.add(a.time));
}

/** Runs the user's "Quran Recite Alarms" shortcut with one alarm time per line (Apple's run-shortcut URL scheme). */
export const SHORTCUT_NAME = 'Quran Recite Alarms';
export const shortcutUrl = (alarms, name = SHORTCUT_NAME) =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(alarms.map((a) => a.time).join('\n'))}`;

const hours = (min) => (min % 60 ? `${(min / 60).toLocaleString('en', { maximumFractionDigits: 1 })} h` : `${min / 60} h`);
/** One line per reminder for the Reminders list: { salat, water, adhkar }, each { on, text }. */
export function reminderSummaries(s) {
  const level = (k) => LEVELS[s[k].level]?.label ?? 'Easy';
  const n = PRAYERS.filter((p) => s.salat.prayers[p]).length;
  const salat = s.salat.on
    ? `${level('salat')} · ${n === 5 ? 'all 5 prayers' : `${n} prayer${n === 1 ? '' : 's'}`}${s.salat.followUp ? ' · before each ends' : ''}`
    : 'Off';
  const water = s.water.on
    ? `${level('water')} · every ${hours(s.water.everyMin)} · ${(s.water.goalMl / 1000).toLocaleString('en')} L a day`
    : 'Off';
  const when = (set) => {
    const m = s.adhkar[set];
    if (m === 'prayer') return set === 'morning' ? 'after Fajr' : 'after Asr';
    if (m === 'time') return `at ${s.adhkar[`${set}Time`]}`;
    return null;
  };
  const parts = [['Morning', when('morning')], ['Evening', when('evening')]].filter(([, w]) => w).map(([k, w]) => `${k} ${w}`);
  const adhkar = s.adhkar.on && parts.length ? parts.join(' · ') : 'Off';
  return { salat: { on: s.salat.on, text: salat }, water: { on: s.water.on, text: water }, adhkar: { on: s.adhkar.on && parts.length > 0, text: adhkar } };
}
