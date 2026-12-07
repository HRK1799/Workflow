// The adhkar player: each dhikr recited, with its Arabic, transliteration and meaning, a tap counter for the times it
// is said, and play-all to the end. It plays the Morning & Evening Adhkar of Hisn al-Muslim (hisnmuslim.com's
// recordings), and any other list (openList): a need's adhkar, or a bundle of ayat, made by readerlist.js. An item
// with no recording is shown for a moment to read, then play-all goes on.
import { ADHKAR, SOURCE, SETS, playsFor, setForNow } from './adhkar.js';
import { unlock, playUrl, stopPlayer } from './player.js';
import { setIcon } from './icons.js';
import { celebrate } from './celebrate.js';
import { readSeconds } from './readerlist.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* this visit only */ } },
};
const dateKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** dayFor(date): that date's prayer times, or null. onAlarmSettings: show the alarm settings. */
export function initAdhkar({ dayFor, onAlarmSettings, beforePlay }) {
  const st = { set: 'morning', i: 0, left: 1, playing: false, plays: 0 };
  // The list being played: [{ ar, translit, en, repeat, audio: [urls], ref, when, note }], its title and source.
  const fromHisn = (d) => ({ ar: d.ar, translit: d.translit, en: d.en, repeat: d.repeat, audio: [d.audio], ref: `Hisn al-Muslim no. ${d.id}` });
  let list = ADHKAR.map(fromHisn);
  let session = { title: '', source: { name: 'Hisn al-Muslim, hisnmuslim.com', url: SOURCE.url }, artist: 'Hisn al-Muslim' };
  let readTimer = null;
  const prefs = store.get('adhkarPrefs', { auto: true, mode: 'once' });
  $('adhkarAuto').checked = prefs.auto;
  $('adhkarMode').value = prefs.mode;
  $('adhkarAuto').onchange = () => { prefs.auto = $('adhkarAuto').checked; store.set('adhkarPrefs', prefs); };
  $('adhkarMode').onchange = () => { prefs.mode = $('adhkarMode').value; store.set('adhkarPrefs', prefs); };

  function renderDone() {
    const done = store.get('adhkarDone', {});
    for (const el of document.querySelectorAll('.adhkar-done')) {
      el.textContent = done[`${dateKey()}-${el.dataset.set}`] ? '✓ Completed today' : '';
    }
  }

  function show() {
    const d = list[st.i];
    $('adhkarSession').textContent = session.title;
    $('adhkarPos').textContent = `${st.i + 1} of ${list.length}`;
    $('adhkarBar').style.width = `${((st.i + 1) / list.length) * 100}%`;
    $('adhkarEveningNote').hidden = !(st.set === 'evening' && /أمسى|أمسينا|amsayna|evening/i.test(d.ar + d.translit + d.en));
    $('adhkarWhen').hidden = !d.when;
    $('adhkarWhen').textContent = d.when ? `When: ${d.when}` : '';
    $('adhkarAr').textContent = d.ar;
    $('adhkarTrWrap').hidden = !d.translit;
    $('adhkarTr').textContent = d.translit;
    $('adhkarEn').textContent = d.en;
    $('adhkarNo').textContent = d.ref;
    $('adhkarItemNote').hidden = !d.note && d.audio.length > 0;
    $('adhkarItemNote').textContent = d.audio.length ? d.note || '' : 'There is no recording of this one: read it.';
    $('adhkarPrev').disabled = st.i === 0;
    $('adhkarNext').disabled = st.i === list.length - 1;
    renderCount();
  }

  function renderCount() {
    const d = list[st.i];
    $('adhkarLeft').textContent = st.left > 0 ? st.left : '✓';
    $('adhkarCountLabel').textContent = st.left > 0
      ? `of ${d.repeat} left · tap` : 'done';
    $('adhkarCount').classList.toggle('done', st.left <= 0);
  }

  function go(i) {
    st.i = Math.max(0, Math.min(list.length - 1, i));
    st.left = list[st.i].repeat;
    st.plays = 0;
    show();
  }

  function setPlaying(on) {
    st.playing = on;
    setIcon($('adhkarPlay'), on ? 'pause' : 'play');
    $('adhkarPlay').setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function finished() {
    if (!st.set) { $('adhkarStatus').textContent = `✓ ${session.title}: finished. May Allah accept it from you.`; return; }
    const done = store.get('adhkarDone', {});
    done[`${dateKey()}-${st.set}`] = true;
    // Keep only the last two weeks.
    store.set('adhkarDone', Object.fromEntries(Object.entries(done).slice(-28)));
    renderDone();
    $('adhkarStatus').textContent = `✓ ${SETS[st.set].title} completed. May Allah accept them from you.`;
    celebrate(`${SETS[st.set].title} completed`, 'check');
  }

  // After one item: play it again, go on to the next, or stop at the end.
  function after() {
    if (prefs.auto && st.i < list.length - 1) { go(st.i + 1); return playCurrent(); }
    setPlaying(false);
    if (st.i === list.length - 1) finished();
  }

  function playCurrent() {
    const d = list[st.i];
    setPlaying(true);
    $('adhkarStatus').textContent = '';
    mediaInfo(d);
    if (!d.audio.length) {
      // No recording: leave time to read it, then go on (or stop here when playing one at a time).
      let left = readSeconds(d);
      const tick = () => {
        if (!st.playing) return;
        if (left <= 0) { readTimer = null; $('adhkarStatus').textContent = ''; return after(); }
        $('adhkarStatus').textContent = prefs.auto && st.i < list.length - 1 ? `Read it · next in ${left} s` : `Read it · ${left} s`;
        left -= 1;
        readTimer = setTimeout(tick, 1000);
      };
      return tick();
    }
    let part = 0; // a Quranic item is recited ayah by ayah
    const next = () => playUrl(d.audio[part], (err) => {
      if (err) { setPlaying(false); $('adhkarStatus').textContent = 'The recitation could not be played (no connection?).'; return; }
      if (!st.playing) return; // paused
      part += 1;
      if (part < d.audio.length) return next();
      st.plays += 1;
      if (prefs.mode === 'count' && st.left > 0) { st.left -= 1; renderCount(); }
      if (st.plays < playsFor(d, prefs.mode)) return playCurrent();
      if (prefs.mode === 'once' && d.repeat === 1 && st.left > 0) { st.left = 0; renderCount(); }
      return after();
    });
    next();
  }

  function pause() { setPlaying(false); stopPlayer(); clearTimeout(readTimer); readTimer = null; }

  // Lock screen and headphone controls while the adhkar play.
  function mediaInfo(d) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: `${session.title} · ${st.i + 1} of ${list.length}`,
        artist: session.artist, album: 'Quran Recite', artwork: [{ src: new URL(`${import.meta.env.BASE_URL}icon-512.png`, location.origin).href, sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.setActionHandler('nexttrack', st.i < list.length - 1 ? () => { go(st.i + 1); playCurrent(); } : null);
      navigator.mediaSession.setActionHandler('previoustrack', st.i > 0 ? () => { go(st.i - 1); playCurrent(); } : null);
    } catch { /* not supported */ }
    void d;
  }

  function start(autoplay) {
    $('adhkarSourceLink').textContent = session.source.name;
    $('adhkarSourceLink').href = session.source.url || '';
    $('adhkarSourceLink').toggleAttribute('href', Boolean(session.source.url));
    $('adhkarSourceLabel').textContent = session.source.label || 'Text, translation and recitation:';
    $('adhkarStatus').textContent = '';
    go(0);
    setPlaying(false);
    $('adhkarSheet').hidden = false;
    if (autoplay) { beforePlay?.(); unlock(); playCurrent(); }
  }
  function open(set, { autoplay = false } = {}) {
    pause();
    st.set = SETS[set] ? set : setForNow(Date.now(), dayFor(new Date()));
    list = ADHKAR.map(fromHisn);
    session = { title: SETS[st.set].title, source: { name: 'Hisn al-Muslim, hisnmuslim.com', url: SOURCE.url }, artist: 'Hisn al-Muslim' };
    start(autoplay);
  }
  /**
   * Plays any list of reader items (readerlist.js). title: shown at the top; source: { label, name, url } for the
   * line at the bottom; artist: for the lock screen. Opened from a tap, so autoplay may start the sound.
   */
  function openList({ title, items, source, artist = 'Quran Recite' }, { autoplay = false } = {}) {
    if (!items.length) return;
    pause();
    st.set = '';
    list = items;
    session = { title, source, artist };
    start(autoplay);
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
    if (st.left === 0 && st.i === list.length - 1) finished();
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

  return { open, openList, close, isOpen: () => !$('adhkarSheet').hidden };
}
