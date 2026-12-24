// A masjid's jamaat times, as the page and the desk show them. The masjid sets them (nothing here is worked out for
// it), except a Maghrib set as "minutes after sunset", whose sunset comes from prayer.js for the masjid's place.
// Every time is India time (IST), whatever the phone's own time zone.
import { prayerHours } from './prayer.js';

export const DAILY = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const STALE_DAYS = 14;
const DAY = 86400000;
const IST = 5.5;

/** India's date, minute of the day and weekday (5 is Friday) at a moment. */
export function istNow(ms = Date.now()) {
  const d = new Date(ms + IST * 3600000);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay() };
}
export const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** Minutes of the day as "4:45 PM". */
export const clock = (min) => `${Math.floor(min / 60) % 12 || 12}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'AM' : 'PM'}`;

/** The times in use on a date: a planned change counts from its day. */
export const timesOn = (m, date) => (m.next && m.next.from <= date ? m.next.times : m.times);
/** A change still to come, or null. */
export const planned = (m, date) => (m.next && m.next.from > date ? m.next : null);

/** Maghrib as minutes of the day on a date. */
export function maghribMin(v, date, lat, lng) {
  if (typeof v === 'string') return minutes(v);
  const [year, month, day] = date.split('-').map(Number);
  return Math.ceil(prayerHours({ year, month, day }, lat, lng, IST).maghrib * 60) + v.after;
}
/** The five daily times on a date: [{ k, min }]. */
export function dayTimes(m, date) {
  const t = timesOn(m, date);
  return DAILY.map((k) => ({ k, min: k === 'maghrib' ? maghribMin(t.maghrib, date, m.lat, m.lng) : minutes(t[k]) }));
}
/** The next jamaat: { k, min, tomorrow }. On Friday the Jumuah times stand in for Dhuhr, where there is Jumuah. */
export function nextJamaat(m, ms = Date.now()) {
  const list = (now) => {
    const jumuah = now.weekday === 5 ? timesOn(m, now.date).jumuah : [];
    return dayTimes(m, now.date).flatMap((x) => (x.k === 'dhuhr' && jumuah.length ? jumuah.map((t) => ({ k: 'jumuah', min: minutes(t) })) : [x]));
  };
  const now = istNow(ms);
  const next = list(now).find((x) => x.min >= now.min);
  return next ? { ...next, tomorrow: false } : { ...list(istNow(ms + DAY))[0], tomorrow: true };
}
/** Whether nobody has confirmed the times for too long. */
export const isStale = (m, ms = Date.now()) => !(ms - m.confirmedAt <= STALE_DAYS * DAY);

/** The area asked of the server for a position: rounded to about 11 km, as for the map search. */
export function networkArea(lat, lng) {
  const c = (x) => Math.round(x * 10) / 10, r = (x) => Math.round(x * 100) / 100;
  return [r(c(lat) - 0.15), r(c(lng) - 0.17), r(c(lat) + 0.15), r(c(lng) + 0.17)].join(',');
}
/** The map's masjids without those that are in the network (the same place, within 80 m). */
export function withoutNetwork(mapped, network, distanceKm) {
  return mapped.filter((o) => !network.some((n) => distanceKm(o.lat, o.lng, n.lat, n.lng) < 0.08));
}
/** A place typed or pasted: "18.52, 73.85", or a full Google Maps or OpenStreetMap link. Null when there is none. */
export function parsePlace(s) {
  const t = String(s ?? '').trim();
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  let x = t;
  if (/%2c/i.test(t)) { try { x = decodeURIComponent(t); } catch { /* as it is */ } }
  const m = x.match(new RegExp(`!3d${num}!4d${num}`)) || x.match(new RegExp(`[?&]mlat=${num}&mlon=${num}`)) || x.match(new RegExp(`[?&](?:q|query|ll|destination)=${num},\\s*${num}`))
    || x.match(new RegExp(`@${num},${num}`)) || x.match(new RegExp(`^${num}\\s*[, ]\\s*${num}$`));
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
