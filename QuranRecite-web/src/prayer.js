// Prayer times, computed on the device from the date, latitude, longitude and the time zone offset: no server, so
// the learner's location never leaves the phone. The standard astronomical method (sun position by the US Naval
// Observatory's approximation, as in the PrayTimes algorithm), with the common calculation methods, Asr by the
// Shafi'i/Maliki/Hanbali shadow (1) or the Hanafi (2), and the angle-based rule for high latitudes.

export const METHODS = {
  MWL: { label: 'Muslim World League', fajr: 18, isha: 17 },
  ISNA: { label: 'ISNA (North America)', fajr: 15, isha: 15 },
  Egypt: { label: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
  Makkah: { label: 'Umm al-Qura, Makkah', fajr: 18.5, ishaMinutes: 90 },
  Karachi: { label: 'University of Islamic Sciences, Karachi', fajr: 18, isha: 18 },
};

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const sin = (d) => Math.sin(rad(d));
const cos = (d) => Math.cos(rad(d));
const tan = (d) => Math.tan(rad(d));
const arcsin = (x) => deg(Math.asin(x));
const arccos = (x) => deg(Math.acos(x));
const arctan2 = (y, x) => deg(Math.atan2(y, x));
const arccot = (x) => deg(Math.atan(1 / x));
const fix = (a, b) => { const r = a - b * Math.floor(a / b); return r < 0 ? r + b : r; };
const fixAngle = (a) => fix(a, 360);
const fixHour = (h) => fix(h, 24);

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(arctan2(cos(e) * sin(L), cos(L)) / 15);
  return { declination: arcsin(sin(e) * sin(L)), equation: q / 15 - RA };
}

/**
 * The day's times as fractional local hours: { fajr, sunrise, dhuhr, asr, maghrib, isha }.
 * date: { year, month (1-12), day }; offset: the time zone's hours from UTC on that date.
 */
export function prayerHours({ year, month, day }, lat, lng, offset, method = 'MWL', asrFactor = 1) {
  const m = METHODS[method] ?? METHODS.MWL;
  const jDate = julian(year, month, day) - lng / (15 * 24);
  const midDay = (t) => fixHour(12 - sunPosition(jDate + t).equation);
  const sunAngleTime = (angle, t, ccw = false) => {
    const decl = sunPosition(jDate + t).declination;
    const noon = midDay(t);
    const h = arccos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon + (ccw ? -h : h);
  };
  const asrTime = (factor, t) => {
    const decl = sunPosition(jDate + t).declination;
    return sunAngleTime(-arccot(factor + tan(Math.abs(lat - decl))), t);
  };
  // From the usual guesses (in days), refined once more with the first result: the sun's position is then taken at
  // (nearly) the moment itself, which matters for Asr at high latitudes in winter.
  let p = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, isha: 18 };
  let t;
  for (let pass = 0; pass < 2; pass++) {
    const g = (k) => (Number.isNaN(p[k]) ? ({ fajr: 5, isha: 18 })[k] : p[k]) / 24;
    t = {
      fajr: sunAngleTime(m.fajr, g('fajr'), true),
      sunrise: sunAngleTime(0.833, g('sunrise'), true),
      dhuhr: midDay(g('dhuhr')),
      asr: asrTime(asrFactor, g('asr')),
      sunset: sunAngleTime(0.833, g('sunset')),
      isha: m.isha != null ? sunAngleTime(m.isha, g('isha')) : NaN,
    };
    p = t;
  }
  for (const k of Object.keys(t)) t[k] += offset - lng / 15;
  // High latitudes (angle-based): Fajr no earlier, and Isha no later, than (angle / 60) of the night from sunrise/sunset.
  const night = fixHour(t.sunrise - t.sunset);
  const fajrPortion = (m.fajr / 60) * night;
  if (Number.isNaN(t.fajr) || fixHour(t.sunrise - t.fajr) > fajrPortion) t.fajr = t.sunrise - fajrPortion;
  if (m.ishaMinutes != null) t.isha = t.sunset + m.ishaMinutes / 60;
  else {
    const ishaPortion = (m.isha / 60) * night;
    if (Number.isNaN(t.isha) || fixHour(t.isha - t.sunset) > ishaPortion) t.isha = t.sunset + ishaPortion;
  }
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.sunset, isha: t.isha };
}

/** Hours to "HH:MM" (rounded to the minute). */
export function hhmm(h) {
  const total = Math.round(fixHour(h) * 60) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** The time zone offset in hours on a calendar day, from the device (daylight saving included). */
export const deviceOffset = ({ year, month, day }) => -new Date(year, month - 1, day, 12).getTimezoneOffset() / 60;

const ymd = (d) => ({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });
const at = (d, hours) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, Math.round(hours * 60));

/**
 * The five prayers of a day with their start and end as Dates, and the Islamic midnight:
 * Fajr until sunrise; Dhuhr until Asr; Asr until Maghrib (sunset); Maghrib until Isha; Isha until the next Fajr.
 */
export function prayerDay(date, lat, lng, { method = 'MWL', asrFactor = 1, offset = deviceOffset } = {}) {
  const today = ymd(date);
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  const h = prayerHours(today, lat, lng, offset(today), method, asrFactor);
  const n = prayerHours(ymd(next), lat, lng, offset(ymd(next)), method, asrFactor);
  const nextFajr = at(next, n.fajr);
  const maghrib = at(date, h.maghrib);
  return {
    prayers: [
      { name: 'Fajr', start: at(date, h.fajr), end: at(date, h.sunrise), endLabel: 'sunrise' },
      { name: 'Dhuhr', start: at(date, h.dhuhr), end: at(date, h.asr), endLabel: 'Asr' },
      { name: 'Asr', start: at(date, h.asr), end: maghrib, endLabel: 'sunset' },
      { name: 'Maghrib', start: maghrib, end: at(date, h.isha), endLabel: 'Isha' },
      { name: 'Isha', start: at(date, h.isha), end: nextFajr, endLabel: 'Fajr' },
    ],
    sunrise: at(date, h.sunrise),
    midnight: new Date((maghrib.getTime() + nextFajr.getTime()) / 2),
  };
}
