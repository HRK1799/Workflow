// The Tafseer page: a surah ayah by ayah, each with its explanation from the chosen work of tafsir, and a player
// that goes through the ayat: the recitation, then the meaning read by a person (where there is a recording), then
// the tafsir read aloud by the phone's own voice. The texts are shown exactly as their source gives them.
import { SURAHS, ayahAudioUrl } from './quran.js';
import { TAFSIRS, tafsirById, loadTafsir, loadArabic, meaningAudioUrl, spoken, chunks, pickVoice, sourceUrl, sourceName } from './tafsir.js';
import { setAudioSession, stopPlayer } from './player.js';
import { setIcon } from './icons.js';
import { scrollBehavior } from './motion.js';

const $ = (id) => document.getElementById(id);
const KEY = 'tafseer';
const load = () => { try { return { recite: true, meaning: true, speak: true, source: 'en-rwwad', surah: 1, from: 1, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { recite: true, meaning: true, speak: true, source: 'en-rwwad', surah: 1, from: 1 }; } };
const keep = (st) => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* this visit only */ } };
const LONG = 700; // characters shown before "Read more"

/** reciter(): the reciter chosen in the app. */
export function initTafseer({ reciter }) {
  let st = load();
  let rows = []; // [{ aya, arabic, text, notes }] of the shown surah
  let voices = [];
  const synth = globalThis.speechSynthesis;
  const audio = new Audio();
  audio.preload = 'auto';
  // The player: which ayah, which step of it, and whether it is going.
  const play = { on: false, i: 0, step: 0, chunk: 0, token: 0 };

  // ---- Choices ----
  const opt = (value, text) => Object.assign(document.createElement('option'), { value: String(value), textContent: text });
  $('tfSurah').replaceChildren(...SURAHS.map(([name, n], i) => opt(i + 1, `${i + 1}. ${name} (${n})`)));
  const byLang = TAFSIRS.reduce((m, t) => ((m[t.language] ||= []).push(t), m), {});
  $('tfSource').replaceChildren(...Object.entries(byLang).map(([language, list]) => {
    const g = Object.assign(document.createElement('optgroup'), { label: language });
    g.append(...list.map((t) => opt(t.id, `${t.name}${t.long ? ' · detailed' : ''}`)));
    return g;
  }));
  function fillFrom() {
    const n = SURAHS[st.surah - 1][1];
    $('tfFrom').replaceChildren(...Array.from({ length: n }, (_, i) => opt(i + 1, String(i + 1))));
    st.from = Math.min(st.from, n);
    $('tfFrom').value = String(st.from);
  }
  function renderChoices() {
    const t = tafsirById(st.source);
    $('tfSurah').value = String(st.surah);
    fillFrom();
    $('tfSource').value = t.id;
    $('tfBy').textContent = `${t.by} · ${t.kind === 'notes' ? 'translation of the meaning with explanatory notes' : 'tafsir'} · ${t.language}`;
    $('tfRecite').checked = st.recite;
    $('tfMeaningWrap').hidden = !t.meaningAudio;
    $('tfMeaning').checked = st.meaning;
    $('tfSpeak').checked = st.speak;
    renderVoiceNote();
    $('tfCredit').replaceChildren(
      `Text: ${t.name}, ${t.by}, as published on `,
      Object.assign(document.createElement('a'), { href: sourceUrl(t, st.surah), target: '_blank', rel: 'noopener', textContent: sourceName(t) }),
      t.src === 'qe' ? ' (shown unchanged, as its terms ask). ' : '. ',
      'Arabic text: api.alquran.cloud. Recitation: everyayah.com.',
      t.meaningAudio ? ' Meaning read by a person: QuranEnc.com.' : '',
    );
  }
  const voice = () => pickVoice(voices, tafsirById(st.source).lang);
  function renderVoiceNote() {
    const t = tafsirById(st.source);
    const none = st.speak && (!synth || (voices.length && !voice()));
    $('tfVoiceNote').hidden = !none;
    $('tfVoiceNote').textContent = !synth
      ? 'This browser cannot read aloud: the tafseer is shown to read.'
      : `This phone has no ${t.language} voice, so the tafseer is shown to read. On Android you can add one in Settings › Text-to-speech; on iPhone in Settings › Accessibility › Spoken Content › Voices.`;
  }
  if (synth) {
    const getVoices = () => { voices = synth.getVoices(); renderVoiceNote(); };
    getVoices();
    synth.addEventListener?.('voiceschanged', getVoices);
  }

  $('tfSurah').onchange = () => { stop(); st = { ...st, surah: Number($('tfSurah').value), from: 1 }; keep(st); renderChoices(); show(); };
  $('tfFrom').onchange = () => { st = { ...st, from: Number($('tfFrom').value) }; keep(st); if (!play.on) { play.i = st.from - 1; renderBar(); } scrollTo(st.from - 1); };
  $('tfSource').onchange = () => { const was = play.on; stop(); st = { ...st, source: $('tfSource').value }; keep(st); renderChoices(); show().then(() => { if (was) start(play.i); }); };
  for (const [id, k] of [['tfRecite', 'recite'], ['tfMeaning', 'meaning'], ['tfSpeak', 'speak']]) {
    $(id).onchange = () => { st = { ...st, [k]: $(id).checked }; keep(st); renderVoiceNote(); };
  }

  // ---- The ayat ----
  function item(r, i) {
    const t = tafsirById(st.source);
    const li = document.createElement('li');
    li.className = 'tf-item';
    li.dataset.i = String(i);
    const head = document.createElement('div');
    head.className = 'tf-head';
    head.append(Object.assign(document.createElement('span'), { className: 'tf-num', textContent: String(r.aya) }));
    const go = document.createElement('button');
    go.className = 'link-like tf-go';
    setIcon(go, 'play', 'Listen from here');
    go.onclick = () => start(i);
    head.append(go);
    const ar = Object.assign(document.createElement('p'), { className: 'tf-ar', lang: 'ar', dir: 'rtl', textContent: r.arabic });
    const body = document.createElement('div');
    body.className = `tf-text${t.rtl ? ' rtl' : ''}`;
    body.lang = t.lang;
    body.dir = t.rtl ? 'rtl' : 'ltr';
    const label = Object.assign(document.createElement('p'), { className: 'tf-label', textContent: t.kind === 'notes' ? 'Meaning' : 'Tafseer' });
    const text = Object.assign(document.createElement('p'), { textContent: r.text });
    body.append(label, text);
    if (r.notes.length) {
      body.append(Object.assign(document.createElement('p'), { className: 'tf-label', textContent: 'Explanatory notes' }));
      const ul = document.createElement('ul');
      ul.className = 'tf-notes';
      ul.append(...r.notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
      body.append(ul);
    }
    const size = r.text.length + r.notes.join('').length;
    if (size > LONG) {
      body.classList.add('folded');
      const more = document.createElement('button');
      more.className = 'link-like tf-more';
      more.textContent = 'Read more';
      more.onclick = () => { const f = body.classList.toggle('folded'); more.textContent = f ? 'Read more' : 'Show less'; };
      li.append(head, ar, body, more);
    } else li.append(head, ar, body);
    return li;
  }
  let shown = '';
  async function show() {
    const t = tafsirById(st.source), want = `${t.id}/${st.surah}`;
    shown = want;
    $('tfList').replaceChildren();
    $('tfList').setAttribute('aria-busy', 'true');
    $('tfMsg').textContent = 'Loading…';
    try {
      const [ar, tf] = await Promise.all([loadArabic(st.surah), loadTafsir(t, st.surah)]);
      if (shown !== want) return; // another surah or work was chosen meanwhile
      const byAya = new Map(tf.map((x) => [x.aya, x]));
      rows = ar.map((a) => ({ ...a, text: byAya.get(a.aya)?.text ?? '', notes: byAya.get(a.aya)?.notes ?? [] }));
      $('tfList').replaceChildren(...rows.map(item));
      $('tfMsg').textContent = '';
      $('tfBar').hidden = false;
      if (!play.on) play.i = Math.min(st.from, rows.length) - 1; // the player starts at the chosen ayah
      renderBar();
      if (st.from > 1) requestAnimationFrame(() => scrollTo(st.from - 1, false));
    } catch {
      if (shown === want) $('tfMsg').textContent = 'The tafseer could not be loaded. Check your connection and try again.';
    }
    $('tfList').removeAttribute('aria-busy');
  }
  function scrollTo(i, smooth = true) {
    $('tfList').children[i]?.scrollIntoView({ behavior: smooth ? scrollBehavior() : 'auto', block: 'start' });
  }

  // ---- The player: recitation → meaning (a person) → tafsir (the phone's voice), ayah after ayah ----
  const STEP_LABEL = ['Recitation', 'Meaning', 'Tafseer'];
  function renderBar() {
    const r = rows[play.i];
    $('tfNowRef').textContent = r ? `${SURAHS[st.surah - 1][0]} ${st.surah}:${r.aya}` : '';
    $('tfNowStep').textContent = play.on ? `${STEP_LABEL[play.step]}${play.step === 2 ? ' · phone voice' : ''}` : 'Paused';
    setIcon($('tfPlay'), play.on ? 'pause' : 'play');
    $('tfPlay').setAttribute('aria-label', play.on ? 'Pause' : 'Play');
    for (const li of $('tfList').children) li.classList.toggle('now', Number(li.dataset.i) === play.i);
    if ('mediaSession' in navigator && r) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: `${SURAHS[st.surah - 1][0]} ${st.surah}:${r.aya}`, artist: `Tafseer · ${tafsirById(st.source).name}`, album: 'Quran Recite' }); } catch { /* not supported */ }
    }
  }
  function halt() {
    play.token += 1;
    audio.pause();
    audio.removeAttribute('src');
    try { synth?.cancel(); } catch { /* fine */ }
  }
  function stop() { play.on = false; halt(); renderBar(); }
  function start(i) {
    if (!rows.length) return;
    stopPlayer(); // the app's other player stops
    setAudioSession('playback');
    // Phones let a page speak only after a tap: this tap opens the way for the voice that follows.
    if (synth && st.speak) { try { synth.cancel(); synth.speak(new SpeechSynthesisUtterance('')); } catch { /* fine */ } }
    play.on = true; play.i = Math.max(0, Math.min(rows.length - 1, i)); play.step = 0; play.chunk = 0;
    scrollTo(play.i);
    run();
  }
  function next() {
    play.step += 1; play.chunk = 0;
    if (play.step > 2) {
      play.step = 0; play.i += 1;
      if (play.i >= rows.length) { play.i = rows.length - 1; stop(); $('tfNowStep').textContent = 'End of the surah'; return; }
      scrollTo(play.i);
    }
    run();
  }
  function playAudio(url, token) {
    audio.src = url;
    audio.onended = () => { if (token === play.token) next(); };
    audio.onerror = () => { if (token === play.token) next(); }; // a missing recording: go on
    audio.play().catch(() => { if (token === play.token) next(); });
  }
  function speak(text, token) {
    const v = voice();
    const parts = chunks(text);
    const say = () => {
      if (token !== play.token) return;
      if (play.chunk >= parts.length) { next(); return; }
      const u = new SpeechSynthesisUtterance(parts[play.chunk]);
      u.lang = v?.lang || tafsirById(st.source).lang;
      try { if (v) u.voice = v; } catch { /* the language alone picks a voice */ }
      u.rate = 0.95;
      u.onend = () => { if (token === play.token) { play.chunk += 1; say(); } };
      u.onerror = () => { if (token === play.token) { play.chunk += 1; say(); } };
      try { synth.speak(u); } catch { play.chunk += 1; setTimeout(say, 0); }
    };
    say();
  }
  function run() {
    halt();
    const token = play.token;
    const t = tafsirById(st.source), r = rows[play.i];
    renderBar();
    if (!r) return;
    if (play.step === 0) {
      if (st.recite) return playAudio(ayahAudioUrl(reciter(), st.surah, r.aya), token);
      return next();
    }
    if (play.step === 1) {
      const url = st.meaning ? meaningAudioUrl(t, st.surah, r.aya) : '';
      return url ? playAudio(url, token) : next();
    }
    // Step 2: the tafsir by the phone's voice (for a translation that was just read by a person: its notes only).
    const text = st.speak && synth && voice() ? spoken(t, r, { withMeaning: !(t.meaningAudio && st.meaning) }) : '';
    if (text) return speak(text, token);
    // Nothing to hear: leave a moment to read before the next ayah.
    setTimeout(() => { if (token === play.token) next(); }, st.recite ? 400 : Math.min(20000, 2500 + r.text.length * 25));
  }
  $('tfPlay').onclick = () => (play.on ? stop() : start(play.i));
  $('tfPrev').onclick = () => start(play.i - 1);
  $('tfNext').onclick = () => start(play.i + 1);
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => start(play.i));
      navigator.mediaSession.setActionHandler('pause', stop);
      navigator.mediaSession.setActionHandler('previoustrack', () => start(play.i - 1));
      navigator.mediaSession.setActionHandler('nexttrack', () => start(play.i + 1));
    } catch { /* not supported */ }
  }

  let ready = false;
  return {
    show() { if (!ready) { ready = true; renderChoices(); show(); } },
    /** Opens at an ayah (from the Recite page). */
    open(surah, ayah) {
      stop();
      st = { ...st, surah, from: ayah }; keep(st);
      ready = true; renderChoices(); play.i = ayah - 1;
      show();
    },
    hide: stop,
  };
}
