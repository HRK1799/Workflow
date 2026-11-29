// Morning and evening adhkar: the text and recitations of Hisn al-Muslim (src/adhkar.json, built unchanged from
// hisnmuslim.com by tools/build_adhkar.py), and when the adhkar alarm rings.
import data from './adhkar.json' with { type: 'json' };

export const ADHKAR = data.items;
export const SOURCE = { name: data.source, url: data.sourceUrl };
export const SETS = {
  morning: { title: 'Morning adhkar', when: 'After Fajr, before sunrise', prayer: 'Fajr' },
  evening: { title: 'Evening adhkar', when: 'After Asr, before Maghrib', prayer: 'Asr' },
};
/** Minutes after the prayer begins that an "after Fajr/Asr" alarm rings. */
export const AFTER_PRAYER_MIN = 15;

export const ADHKAR_DEFAULTS = { on: false, morning: 'prayer', evening: 'prayer', morningTime: '06:00', eveningTime: '17:00' };

const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/**
 * When the alarm rings on `date` for each set: [{ set, at (ms) }]. s: { morning, evening: 'prayer'|'time'|'off',
 * morningTime, eveningTime }. day: that date's prayerDay ({ prayers: [{ name, start }] }) or null without a location,
 * in which case an "after the prayer" alarm is skipped.
 */
export function adhkarAlarms(date, s, day) {
  const out = [];
  for (const set of ['morning', 'evening']) {
    const mode = s[set];
    if (mode === 'time') {
      out.push({ set, at: new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, hm(s[`${set}Time`])).getTime() });
    } else if (mode === 'prayer') {
      const p = day?.prayers?.find((x) => x.name === SETS[set].prayer);
      if (p) out.push({ set, at: p.start.getTime() + AFTER_PRAYER_MIN * 60000 });
    }
  }
  return out;
}

/** Which set fits the time of day: morning until Dhuhr begins (or noon without prayer times), then evening. */
export function setForNow(now, day) {
  const dhuhr = day?.prayers?.find((x) => x.name === 'Dhuhr')?.start;
  const d = new Date(now);
  const noon = dhuhr ? dhuhr.getTime() : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
  return now < noon ? 'morning' : 'evening';
}

/** How many times to play a dhikr's recording: once each, or as many times as it is said. */
export const playsFor = (item, mode) => (mode === 'count' ? item.repeat : 1);
