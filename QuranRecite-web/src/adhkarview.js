// The Morning & Evening Adhkar player: each dhikr of Hisn al-Muslim recited (hisnmuslim.com's recordings), with its
// Arabic, transliteration and meaning, a tap counter for the times it is said, and play-all to the end.
import { ADHKAR, SOURCE, SETS, playsFor, setForNow } from './adhkar.js';
import { unlock, playUrl, stopPlayer } from './player.js';
import { setIcon } from './icons.js';
import { celebrate } from './celebrate.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } },
};
const dateKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** dayFor(date): that date's prayer times, or null. onAlarmSettings: show the alarm settings. */
export function initAdhkar({ dayFor, onAlarmSettings, beforePlay }) {
  const st = { set: 'morning', i: 0, left: 1, playing: false, plays: 0 };
  const prefs = store.get('adhkarPrefs', { auto: true, mode: 'once' });
  $('adhkarAuto').checked = prefs.auto;
  $('adhkarMode').value = prefs.mode;
  $('adhkarAuto').onchange = () => { prefs.auto = $('adhkarAuto').checked; store.set('adhkarPrefs', prefs); };
  $('adhkarMode').onchange = () => { prefs.mode = $('adhkarMode').value; store.set('adhkarPrefs', prefs); };
  $('adhkarSourceLink').href = SOURCE.url;

  function renderDone() {
    const done = store.get('adhkarDone', {});
    for (const el of document.querySelectorAll('.adhkar-done')) {
      el.textContent = done[`${dateKey()}-${el.dataset.set}`] ? '✓ Completed today' : '';
    }
  }

  function show() {
    const d = ADHKAR[st.i];
    $('adhkarSession').textContent = SETS[st.set].title;
    $('adhkarPos').textContent = `${st.i + 1} of ${ADHKAR.length}`;
    $('adhkarBar').style.width = `${((st.i + 1) / ADHKAR.length) * 100}%`;
    $('adhkarEveningNote').hidden = !(st.set === 'evening' && /أمسى|أمسينا|amsayna|evening/i.test(d.ar + d.translit + d.en));
    $('adhkarAr').textContent = d.ar;
    $('adhkarTr').textContent = d.translit;
    $('adhkarEn').textContent = d.en;
    $('adhkarNo').textContent = `Hisn al-Muslim no. ${d.id}`;
    $('adhkarPrev').disabled = st.i === 0;
    $('adhkarNext').disabled = st.i === ADHKAR.length - 1;
    renderCount();
  }

  function renderCount() {
    const d = ADHKAR[st.i];
    $('adhkarLeft').textContent = st.left > 0 ? st.left : '✓';
    $('adhkarCountLabel').textContent = st.left > 0
      ? `of ${d.repeat} left · tap` : 'done';
    $('adhkarCount').classList.toggle('done', st.left <= 0);
  }

  function go(i) {
    st.i = Math.max(0, Math.min(ADHKAR.length - 1, i));
    st.left = ADHKAR[st.i].repeat;
    st.plays = 0;
    show();
  }

  function setPlaying(on) {
    st.playing = on;
    setIcon($('adhkarPlay'), on ? 'pause' : 'play');
    $('adhkarPlay').setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function finished() {
    const done = store.get('adhkarDone', {});
    done[`${dateKey()}-${st.set}`] = true;
    // Keep only the last two weeks.
    store.set('adhkarDone', Object.fromEntries(Object.entries(done).slice(-28)));
    renderDone();
    $('adhkarStatus').textContent = `✓ ${SETS[st.set].title} completed. May Allah accept them from you.`;
    celebrate(`${SETS[st.set].title} completed`, 'check');
  }

  function playCurrent() {
    const d = ADHKAR[st.i];
    setPlaying(true);
    $('adhkarStatus').textContent = '';
    mediaInfo(d);
    playUrl(d.audio, (err) => {
      if (err) { setPlaying(false); $('adhkarStatus').textContent = 'The recitation could not be played (no connection?).'; return; }
      if (!st.playing) return; // paused
      st.plays += 1;
      if (prefs.mode === 'count' && st.left > 0) { st.left -= 1; renderCount(); }
      if (st.plays < playsFor(d, prefs.mode)) return playCurrent();
      if (prefs.mode === 'once' && d.repeat === 1 && st.left > 0) { st.left = 0; renderCount(); }
      if (prefs.auto && st.i < ADHKAR.length - 1) { go(st.i + 1); return playCurrent(); }
      setPlaying(false);
      if (st.i === ADHKAR.length - 1) finished();
    });
  }

  function pause() { setPlaying(false); stopPlayer(); }

  // Lock screen and headphone controls while the adhkar play.
  function mediaInfo(d) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: `${SETS[st.set].title} · ${st.i + 1} of ${ADHKAR.length}`,
        artist: 'Hisn al-Muslim', album: 'Quran Recite', artwork: [{ src: new URL(`${import.meta.env.BASE_URL}icon-512.png`, location.origin).href, sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.setActionHandler('nexttrack', st.i < ADHKAR.length - 1 ? () => { go(st.i + 1); playCurrent(); } : null);
      navigator.mediaSession.setActionHandler('previoustrack', st.i > 0 ? () => { go(st.i - 1); playCurrent(); } : null);
    } catch { /* not supported */ }
    void d;
  }

  function open(set, { autoplay = false } = {}) {
    st.set = SETS[set] ? set : setForNow(Date.now(), dayFor(new Date()));
    $('adhkarStatus').textContent = '';
    go(0);
    setPlaying(false);
    $('adhkarSheet').hidden = false;
    if (autoplay) { beforePlay?.(); unlock(); playCurrent(); }
  }
  function close() { pause(); $('adhkarSheet').hidden = true; }

  $('adhkarPlay').onclick = () => {
    if (st.playing) return pause();
    beforePlay?.();
    unlock(); // inside the tap, for iOS
    playCurrent();
  };
  $('adhkarPrev').onclick = () => { const was = st.playing; pause(); go(st.i - 1); if (was) { unlock(); playCurrent(); } };
  $('adhkarNext').onclick = () => { const was = st.playing; pause(); go(st.i + 1); if (was) { unlock(); playCurrent(); } };
  $('adhkarCount').onclick = () => {
    if (st.left <= 0) return;
    st.left -= 1;
    renderCount();
    if (navigator.vibrate) navigator.vibrate(15);
    if (st.left === 0 && st.i === ADHKAR.length - 1) finished();
  };
  $('adhkarClose').onclick = close;
  $('adhkarSheet').onclick = (e) => { if (e.target === $('adhkarSheet')) close(); };
  $('adhkarMorning').onclick = () => open('morning');
  $('adhkarEvening').onclick = () => open('evening');
  $('adhkarAlarmLink').onclick = () => onAlarmSettings?.();
  renderDone();

  // Opened from an adhkar alarm: ?adhkar=morning|evening. iPhone needs a tap before sound, so it opens ready to play.
  const q = new URLSearchParams(location.search);
  if (q.get('adhkar')) {
    open(q.get('adhkar'));
    $('adhkarStatus').textContent = 'Tap ▶ to start the recitation.';
    history.replaceState(null, '', location.pathname);
  }

  return { open, close, isOpen: () => !$('adhkarSheet').hidden };
}
