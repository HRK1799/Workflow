// The Today tab: the five prayers with their start and end, the next prayer, the Daily Ayah and the review list.
import { METHODS, prayerDay } from './prayer.js';
import { dailyAyah } from './daily.js';
import { SURAHS } from './quran.js';
import { ayahText } from './ayahtext.js';
import { savedLocation, setLocation, requestLocation, onLocation } from './location.js';
import { setIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const time = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

function until(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

export function initToday({ openAyah, play, marks, review, reciter, onBookmarksChanged }) {
  $('method').replaceChildren(...Object.entries(METHODS).map(([k, m]) => Object.assign(document.createElement('option'), { value: k, textContent: m.label })));
  $('method').value = store.get('method', 'MWL') in METHODS ? store.get('method', 'MWL') : 'MWL';
  $('asrSchool').value = store.get('asrSchool', '1');
  $('method').onchange = () => { store.set('method', $('method').value); renderPrayers(); };
  $('asrSchool').onchange = () => { store.set('asrSchool', $('asrSchool').value); renderPrayers(); };

  function renderPrayers() {
    const loc = savedLocation();
    const now = new Date();
    $('prayerDate').textContent = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    // With a location, the Home card above shows the next prayer; the table here gives the whole day.
    $('nextPrayer').hidden = Boolean(loc);
    if (!loc) {
      $('prayerTable').hidden = true;
      $('nextPrayer').textContent = 'Tap “Use my location” to see today’s prayer times.';
      $('midnight').textContent = '';
      $('locationNote').textContent = '';
      return;
    }
    $('manualLat').value = loc.lat; $('manualLng').value = loc.lng;
    $('locationNote').textContent = `${loc.lat.toFixed(3)}, ${loc.lng.toFixed(3)} · on this phone only`;
    const opts = { method: $('method').value, asrFactor: Number($('asrSchool').value) };
    let day = prayerDay(now, loc.lat, loc.lng, opts);
    // After Isha has begun, the current prayer runs until tomorrow's Fajr; before today's Fajr, yesterday's Isha runs.
    const yesterday = prayerDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1), loc.lat, loc.lng, opts);
    const current = [...yesterday.prayers.slice(4), ...day.prayers].find((p) => now >= p.start && now < p.end);
    let next = day.prayers.find((p) => p.start > now);
    if (!next) next = prayerDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), loc.lat, loc.lng, opts).prayers[0];
    $('nextPrayer').textContent = `${current ? `Now: ${current.name}, until ${time(current.end)}. ` : ''}Next: ${next.name} at ${time(next.start)} (in ${until(next.start - now)})`;
    $('prayerTable').hidden = false;
    $('prayerTable').tBodies[0].replaceChildren(...day.prayers.map((p) => {
      const tr = document.createElement('tr');
      if (current && current.name === p.name && current.start.getTime() === p.start.getTime()) tr.className = 'now';
      for (const text of [p.name, time(p.start), `${time(p.end)} (${p.endLabel})`]) tr.append(Object.assign(document.createElement('td'), { textContent: text }));
      return tr;
    }));
    $('midnight').textContent = `Sunrise ${time(day.sunrise)} · Islamic midnight ${time(day.midnight)} (Isha is best prayed before it).`;
  }

  async function useLocation(button) {
    const label = button.innerHTML;
    button.disabled = true;
    setIcon(button, 'pin', 'Finding you…');
    try { await requestLocation(); } catch (e) { $('nextPrayer').hidden = false; $('nextPrayer').textContent = e.message; }
    button.disabled = false;
    button.innerHTML = label;
  }
  $('useLocation').onclick = () => useLocation($('useLocation'));
  $('saveManual').onclick = () => {
    const lat = Number($('manualLat').value), lng = Number($('manualLng').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || $('manualLat').value === '') {
      $('nextPrayer').hidden = false;
      $('nextPrayer').textContent = 'Enter a latitude (−90 to 90) and a longitude (−180 to 180).';
      return;
    }
    setLocation(lat, lng, 'manual');
  };
  onLocation(() => renderPrayers());

  // The Daily Ayah.
  const daily = dailyAyah();
  const dailyRef = `${SURAHS[daily.surah - 1][0]} ${daily.surah}:${daily.ayah}`;
  $('dailyRef').textContent = dailyRef;
  const dailyLoading = (on) => { for (const id of ['dailyArabic', 'dailyTranslation']) { $(id).classList.toggle('skeleton', on); $(id).setAttribute('aria-busy', String(on)); } };
  dailyLoading(true);
  ayahText(daily.surah, daily.ayah).finally(() => dailyLoading(false)).then((t) => {
    $('dailyArabic').textContent = t.arabic;
    $('dailyTranslation').textContent = t.translation;
  }).catch(() => { $('dailyTranslation').textContent = 'The ayah text could not be loaded (no connection?).'; });
  const markLabel = () => { const on = marks.has(daily.surah, daily.ayah); setIcon($('dailyBookmark'), on ? 'star-fill' : 'star', on ? 'Bookmarked' : 'Bookmark'); };
  markLabel();
  $('dailyBookmark').onclick = () => { marks.toggle(daily.surah, daily.ayah); markLabel(); onBookmarksChanged(); };
  $('dailyListen').onclick = () => play($('dailyListen'), daily.surah, daily.ayah, reciter());
  $('dailyPractise').onclick = () => openAyah(daily.surah, daily.ayah);

  // Review today.
  function renderReview() {
    const due = review.due();
    $('reviewNote').textContent = due.length
      ? `${due.length} ${due.length === 1 ? 'ayah' : 'ayat'} to revise today. Tap one to recite it.`
      : review.count() ? 'Nothing to revise today. Well done — keep reciting.' : 'Your revision plan starts with your first checked recitation.';
    $('reviewList').replaceChildren(...due.map((x) => {
      const li = document.createElement('li');
      const b = Object.assign(document.createElement('button'), { textContent: `${SURAHS[x.surah - 1][0]} ${x.surah}:${x.ayah}` });
      b.onclick = () => openAyah(x.surah, x.ayah);
      li.append(b);
      return li;
    }));
  }

  renderPrayers();
  renderReview();
  setInterval(renderPrayers, 30000);
  /** The prayer day for a date at the saved location and settings, or null without a location. */
  function dayFor(date) {
    const loc = savedLocation();
    return loc ? prayerDay(date, loc.lat, loc.lng, { method: $('method').value, asrFactor: Number($('asrSchool').value) }) : null;
  }

  return { renderReview, renderPrayers, dayFor };
}
