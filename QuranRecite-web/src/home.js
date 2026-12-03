// The Home dashboard's logic: the prayer now and next (with a countdown), what is due today, and the dates.
// Pure functions of the time and the app's state, so they can be tested without a page.

/**
 * The prayer whose time it is now and the next one to begin. dayFor(date): that date's prayer day ({ prayers: [{
 * name, start, end }] }) or null without a location. After Isha begins, the current prayer runs until Fajr.
 */
export function prayerNow(now, dayFor) {
  const d = new Date(now);
  const at = (offset) => dayFor(new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset));
  const today = at(0);
  if (!today) return null;
  const yesterday = at(-1);
  const current = [...(yesterday?.prayers.slice(4) ?? []), ...today.prayers].find((p) => now >= p.start && now < p.end) ?? null;
  const next = today.prayers.find((p) => p.start > now) ?? at(1)?.prayers[0] ?? null;
  return { current, next };
}

/** "in 1 h 12 min", "in 5 min", "now". */
export function countdown(ms) {
  const m = Math.ceil(Math.max(0, ms) / 60000);
  if (m <= 0) return 'now';
  return m >= 60 ? `in ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `in ${m} min`;
}

/** Today's date in the Hijri calendar (Umm al-Qura), or '' where the browser lacks it. */
export function hijriDate(now, locale = 'en') {
  try {
    const s = new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura`, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(now));
    return /AH|\d{4}/.test(s) ? s.replace(/\s*AH$/, ' AH') : '';
  } catch { return ''; }
}

/**
 * What is due today, in the order to do it: [{ id, icon, title, detail, done }].
 * s: { adhkarSet: 'morning'|'evening', adhkarDone, adhkarOn (alarm set), waterMl, waterGoalMl, waterOn,
 *      reviewDue, takesToday, goal }
 */
export function dueToday(s) {
  const items = [];
  const set = s.adhkarSet === 'evening' ? 'Evening' : 'Morning';
  items.push({ id: 'adhkar', icon: s.adhkarSet === 'evening' ? 'moon' : 'sunrise', title: `${set} adhkar`,
    detail: s.adhkarDone ? 'Done today' : 'Listen and follow along', done: Boolean(s.adhkarDone) });
  if (s.reviewDue > 0) items.push({ id: 'review', icon: 'repeat', title: 'Revision', detail: `${s.reviewDue} ${s.reviewDue === 1 ? 'ayah' : 'ayat'} to revise`, done: false });
  if (s.goal > 0) items.push({ id: 'goal', icon: 'target', title: 'Daily goal', detail: `${Math.min(s.takesToday, s.goal)} of ${s.goal} takes`, done: s.takesToday >= s.goal });
  if (s.waterOn || s.waterMl > 0) {
    const l = (ml) => (ml / 1000).toLocaleString('en', { maximumFractionDigits: 1 });
    items.push({ id: 'water', icon: 'drop', title: 'Water', detail: `${l(s.waterMl)} of ${l(s.waterGoalMl)} L`, done: s.waterMl >= s.waterGoalMl,
      progress: Math.min(1, s.waterMl / s.waterGoalMl) });
  }
  // Open items first, then the done ones, each keeping its order.
  return [...items.filter((x) => !x.done), ...items.filter((x) => x.done)];
}

/** The "continue" card: the ayah last chosen, or Al-Fatihah for a first recitation. */
export function continueAt(last, hasPractised) {
  const surah = Number(last?.surah) || 1, ayah = Number(last?.ayah) || 1;
  return { surah, ayah, label: hasPractised ? 'Continue reciting' : 'Start your first recitation' };
}
