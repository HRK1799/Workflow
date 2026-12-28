// Read Quran: runs Quran Lab's TajweedFormer model in the learner's browser. The SDK hears the recitation and
// reports what it heard. After a take of a chosen ayah, the correction log comes only from Quran Lab's documented
// feedback engine (feedback/engine.js, proven by the engine vectors), worded as what was heard against what the ayah
// has. Takes and recordings are kept on the phone, where the voice changer (studio.js) modifies them.
import { TajweedClient } from '@quran-lab/tajweedformer';
import { tokensToArabic } from './arabic.js';
import { audioContext, startMicrophone, renderVoice, bufferToWav } from './mic.js';
import { SURAHS, RECITERS, ayahAudioUrl } from './quran.js';
import { initStudio, addRecording, stopPlayback, isRecording } from './studio.js';
import { unlock, playUrl, playBlob, stopPlayer, setAudioSession } from './player.js';
import { correctionLog, cannotJudge, ENGINE_HEADS } from './feedback/correction.js';
import { ayahText } from './ayahtext.js';
import { bookmarks } from './bookmarks.js';
import { progress } from './progress.js';
import { reviewSchedule } from './review.js';
import { initToday } from './todayview.js';
import { initQibla } from './qiblaview.js';
import { initMasjids } from './masjidview.js';
import { returnAfterSignIn } from './masjidnet.js';
import { initReminders } from './reminderview.js';
import { onLocation } from './location.js';
import { initProfile } from './profileview.js';
import { initGate } from './gate.js';
import { qa } from './qa.js';
import { signedIn, accountsAvailable } from './account.js';
import { initNav } from './nav.js';
import { initTafseer } from './tafsirview.js';
import { initAsk } from './askview.js';
import { initBell } from './bellview.js';
import { installIcons, setIcon } from './icons.js';
import { initAdhkar } from './adhkarview.js';
import { shareApp } from './share.js';
import { applyLook, initSupport } from './supportview.js';
import { initHome } from './homeview.js';
import { celebrate, streakMessage } from './celebrate.js';
import { searchSurahs, pushRecent } from './picker.js';
import { initSetup } from './setupview.js';
import { loadReading, saveReading, applyReading, stepSize, sizeLabel, SIZES } from './reading.js';
import { scrollBehavior } from './motion.js';
import { initDhikr } from './dhikrview.js';
import { initAdhkarPage } from './adhkarpage.js';

installIcons();
applyLook(); // a supporter's theme and icon, before anything is drawn
let reading = loadReading();
applyReading(reading); // the Quran text size and translations, before anything is drawn

const $ = (id) => document.getElementById(id);
const status = (text) => { $('status').textContent = text; };
const describe = (e) => (e && e.code ? `${e.code}: ${e.fix ?? e.message}` : e?.message ?? String(e));

const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

// ---- What was heard --------------------------------------------------------------------------------------------

/** What was heard, as Arabic letters: the settled part as it is, the tail that can still change in grey. */
function show(decoded) {
  const names = decoded.tokens.map((t) => t.name);
  const settled = Math.min(decoded.settled, names.length);
  const all = tokensToArabic(names, { final: decoded.isFinal });
  const fixed = decoded.isFinal ? all : tokensToArabic(names.slice(0, settled), { final: false });
  const split = all.startsWith(fixed) ? fixed.length : 0;
  $('settled').textContent = all.slice(0, split);
  $('tentative').textContent = all.slice(split);
  $('tokens').textContent = names.join(' ');
}

function clear() {
  for (const id of ['settled', 'tentative', 'tokens']) $(id).textContent = '';
}

// ---- Playback buttons ----------------------------------------------------------------------------------------------

let playingButton = null;

function stopAll() {
  stopListening();
  stopPlayback();
  stopPlayer();
}

/** Plays through the shared player and shows ■ Stop on the button until it ends. */
function playOn(button, start) {
  if (playingButton === button) { stopAll(); return; }
  stopAll();
  unlock(); // inside the tap, for iOS
  const idle = button.innerHTML;
  playingButton = button;
  setIcon(button, 'stop', 'Stop');
  const done = (err) => {
    if (playingButton === button) playingButton = null;
    button.innerHTML = idle;
    if (err) status(`Could not play: ${err.message ?? err}`);
  };
  Promise.resolve(start(done)).catch(done);
}

const chosen = () => ({ surah: Number($('surah').value), ayah: Number($('ayah').value), reciter: $('reciter').value });

$('playReciter').onclick = () => {
  const { surah, ayah, reciter } = chosen();
  store.set('surah', surah); store.set('ayah', ayah); store.set('reciter', reciter);
  playOn($('playReciter'), (done) => playUrl(ayahAudioUrl(reciter, surah, ayah), done));
};

// ---- Takes -----------------------------------------------------------------------------------------------------

let client;
let model;
let session = null;
let mic = null;
/** The last checked take: { surah, ayah, samples, sampleRate }. */
let checked = null;

function setBusy(busy) {
  $('recite').hidden = busy;
  $('stop').hidden = !busy;
}

/** One take from the microphone, or from a sample clip. The microphone take ends after 1.5 s of silence or on Stop. */
async function take(clip) {
  if (!model || session || isRecording()) return;
  if (!clip) audioContext(); // inside the tap: iOS only starts audio from a user gesture
  stopAll();
  clear();
  $('log').hidden = true;
  setBusy(true);
  const { surah, ayah } = chosen();
  const check = !clip && $('checkTake').checked;
  let finalText = '';
  let heads = null;
  let context = null;
  try {
    // The context the take runs in, named in the session so the calibration's thresholds match it.
    context = (await client.diagnose()).context ?? model.defaultContext;
    if (clip) {
      status(`Playing sample clip ${clip.name}…`);
      session = await model.listen({ from: clip, pace: 'fast' });
    } else {
      status('Listening…');
      setAudioSession('play-and-record');
      const rate = audioContext().sampleRate;
      session = model.session({ sampleRate: rate, endOnSilenceMs: 1500, context, heads: ENGINE_HEADS });
      const s = session;
      let live = true; // the take can end on silence while the microphone still sends a block or two
      mic = await startMicrophone((block) => {
        if (!live) return;
        try { s.push(block); } catch { live = false; }
      });
      s.events && (async () => { for await (const e of s.events) if (e.type === 'ended') { live = false; mic?.stop(); } })().catch(() => {});
    }
    for await (const chunk of session.chunks) {
      show(chunk.decoded);
      if (chunk.decoded.isFinal) finalText = chunk.decoded.text;
    }
    heads = await session.finish().catch(() => null);
    status('Tap Recite for another take.');
  } catch (e) {
    status(e?.name === 'NotAllowedError' ? 'Allow the microphone for this site (Settings › Safari › Microphone).' : describe(e));
  }
  setAudioSession('playback');
  let samples = null, rate = 0;
  if (mic) {
    mic.stop();
    samples = mic.recording();
    rate = mic.sampleRate;
    const heard = $('settled').textContent + $('tentative').textContent;
    mic = null;
    if (samples.length > 0) await addRecording({ samples, sampleRate: rate, heard, kind: 'recite' }).catch(() => {});
  }
  session = null;
  setBusy(false);
  let noDifferences = false;
  if (check && heads && samples?.length) noDifferences = await showLog({ heads, context, surah, ayah, samples, sampleRate: rate });
  if (samples?.length) {
    const before = practice.summary();
    practice.addTake({ surah, ayah, clear: noDifferences });
    const after = practice.summary();
    showProgress();
    if (noDifferences) refreshAyah();
    // Celebrate the effort, never a score: the daily goal, then the first take of a streak day.
    const goal = dailyGoal();
    if (goal && before.today < goal && after.today >= goal) celebrate(`Daily goal reached: ${goal} take${goal === 1 ? '' : 's'} today!`, 'target');
    else if (before.today === 0 && streakMessage(after.streak)) celebrate(streakMessage(after.streak), 'flame');
    else if (before.today === 0) celebrate('First recitation today. Well done!', 'mic');
  }
  if (check && heads && samples?.length) { revisions.record(surah, ayah, noDifferences); today?.renderReview(); }
  return finalText;
}

async function stopTake() {
  await session?.finish().catch(() => {});
  mic?.stop();
}

document.addEventListener('visibilitychange', () => { if (document.hidden && mic) stopTake(); });

// ---- The correction log ------------------------------------------------------------------------------------------

let tajweedTable = null;
/** The tajweed table, fetched once (about 250 KB compressed) when the first take is checked. */
async function loadTable() {
  tajweedTable ??= fetch(`${import.meta.env.BASE_URL}tajweed-table.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const t = await tajweedTable;
  if (!t) tajweedTable = null; // try again next time
  return t;
}

function citeBlock(c) {
  const box = document.createElement('div');
  box.className = 'cite';
  const head = Object.assign(document.createElement('p'), { className: 'cite-head', textContent: 'Where the books state this rule' });
  const name = document.createElement('p');
  name.append(Object.assign(document.createElement('span'), { lang: 'ar', dir: 'rtl', className: 'cite-ar', textContent: c.name_ar ?? '' }));
  if (c.name_en) name.append(` (${c.name_en})`);
  box.append(head, name);
  if (c.row) {
    const r = c.row;
    const where = [r.work_ar, r.work].filter(Boolean).join(' · ');
    const place = [r.volume != null ? `vol. ${r.volume}` : null, r.page != null ? `p. ${r.page}` : null, r.bayt != null ? `bayt ${r.bayt}` : null].filter(Boolean).join(', ');
    const p = document.createElement('p');
    p.textContent = [where, r.author, r.edition, place].filter(Boolean).join(' — ');
    box.append(p);
    if (r.excerpt && !r.remark) box.append(Object.assign(document.createElement('p'), { lang: 'ar', dir: 'rtl', className: 'cite-excerpt', textContent: r.excerpt }));
    const s = Object.assign(document.createElement('p'), { className: 'note', textContent: c.statusWords ?? '' });
    if (r.url) {
      const a = Object.assign(document.createElement('a'), { href: r.url, target: '_blank', rel: 'noopener', textContent: 'Open the page' });
      s.append(' · ', a);
    }
    box.append(s);
  }
  return box;
}

async function showLog({ heads, context, surah, ayah, samples, sampleRate }) {
  const why = cannotJudge(model);
  $('log').hidden = false;
  $('logEntries').replaceChildren();
  checked = { surah, ayah, samples, sampleRate };
  const where = `${SURAHS[surah - 1][0]} ${surah}:${ayah}`;
  if (why) { $('logSummary').textContent = why; return false; }
  $('logSummary').textContent = `Checking your take of ${where}…`;
  await new Promise((r) => setTimeout(r, 30)); // let the status show before the work
  try {
    await model.reference.fetch();
    const ref = await model.reference.units(surah, ayah);
    const names = Array.from({ length: model.tokens.count }, (_, id) => model.tokens.name(id));
    const table = await loadTable();
    const { entries, madd } = correctionLog({
      heads, calibration: model.calibration.json, context, ref, names, table, surah, ayah, qalqalah: $('checkQalqalah').checked,
    });
    $('logScope').textContent = `Checked: letters, vowels${madd ? ', madd (lengthening)' : ''}${$('checkQalqalah').checked ? ', qalqalah (experimental)' : ''}.`
      + (madd ? '' : ' Madd could not be checked for this ayah.');
    if (!entries.length) {
      $('logSummary').innerHTML = '<span class="log-ok">✓ No differences found</span> in ';
      $('logSummary').append(`${where}.`);
      return true;
    }
    $('logSummary').textContent = `${entries.length} place${entries.length > 1 ? 's' : ''} in ${where} where the model heard something other than what the ayah has:`;
    for (const e of entries) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="log-what"></span>
        <div class="log-words"><span>The ayah has</span><span lang="ar" dir="rtl" class="log-expected"></span>
        <span class="heard-label">The model heard</span><span lang="ar" dir="rtl" class="log-heard"></span></div>`;
      li.querySelector('.log-what').textContent = `Word ${e.word}: ${e.what}`;
      li.querySelector('.log-expected').textContent = e.expected;
      if (e.heard) li.querySelector('.log-heard').textContent = e.heard;
      else { li.querySelector('.log-heard').remove(); li.querySelector('.heard-label').remove(); }
      if (e.detail) li.append(Object.assign(document.createElement('p'), { className: e.experimental ? 'log-detail experimental' : 'log-detail', textContent: e.detail }));
      if (e.cite) li.append(citeBlock(e.cite));
      $('logEntries').append(li);
    }
  } catch (e) {
    $('logSummary').textContent = `Could not check this take: ${describe(e)}`;
  }
  return false;
}

$('logHear').onclick = () => {
  if (!checked) return;
  const url = ayahAudioUrl($('reciter').value, checked.surah, checked.ayah);
  playOn($('logHear'), (done) => playUrl(url, done));
};

$('logMine').onclick = () => {
  if (!checked) return;
  const { samples, sampleRate } = checked;
  playOn($('logMine'), async (done) => playBlob(bufferToWav(await renderVoice(samples, sampleRate, 0)), done));
};

// ---- Pickers -----------------------------------------------------------------------------------------------------

function option(value, label) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = label;
  return o;
}

function fillAyat() {
  const n = SURAHS[Number($('surah').value) - 1][1];
  const keep = Math.min(Number($('ayah').value) || 1, n);
  $('ayah').replaceChildren(...Array.from({ length: n }, (_, i) => option(i + 1, String(i + 1))));
  $('ayah').value = keep;
}

$('surah').replaceChildren(...SURAHS.map(([name, n], i) => option(i + 1, `${i + 1}. ${name} (${n})`)));
$('reciter').replaceChildren(...RECITERS.map(([id, name]) => option(id, name)));
$('surah').value = store.get('surah', '1');
fillAyat();
$('ayah').value = Math.min(Number(store.get('ayah', '1')), SURAHS[Number($('surah').value) - 1][1]);
if (RECITERS.some(([id]) => id === store.get('reciter'))) $('reciter').value = store.get('reciter');
$('surah').onchange = () => { $('ayah').value = 1; fillAyat(); store.set('surah', $('surah').value); store.set('ayah', 1); refreshAyah(); };
$('ayah').onchange = () => { store.set('ayah', $('ayah').value); refreshAyah(); };
$('reciter').onchange = () => store.set('reciter', $('reciter').value);
try { $('checkTake').checked = store.get('checkTake', '1') === '1'; } catch { /* default on */ }
$('checkTake').onchange = () => store.set('checkTake', $('checkTake').checked ? '1' : '0');
$('checkQalqalah').checked = store.get('checkQalqalah', '0') === '1';
$('checkQalqalah').onchange = () => store.set('checkQalqalah', $('checkQalqalah').checked ? '1' : '0');

// ---- The ayah: text, navigation, bookmarks, progress ---------------------------------------------------------------

const marks = bookmarks();
const practice = progress();
const revisions = reviewSchedule();
let today = null;
let profile = null;

// ---- Tabs: Today, Recite, Qibla ------------------------------------------------------------------------------------

let setup = null;
/** The daily goal: the account's, else the one chosen in first-run setup on this phone. */
const dailyGoal = () => profile?.goal() || setup?.goal() || 0;
const dhikr = initDhikr();
const adhkarPage = initAdhkarPage({
  openDhikr: (id) => dhikr.open(id),
  listen: (list, opts) => adhkar.openList(list, opts), // adhkar: the reader, set up below
  reciter: () => $('reciter').value,
});
const TABS = ['home', 'welcome', 'profile', 'recite', 'dhikr', 'adhkar', 'tafseer', 'ask', 'prayer', 'settings', 'masjids', 'qibla', 'reminders', 'support', 'more'];
// Pages reached from More: the tab bar keeps More lit and the top bar shows a back button.
const UNDER_MORE = ['adhkar', 'tafseer', 'reminders', 'settings', 'masjids', 'qibla', 'profile', 'support', 'welcome'];
const tafseer = initTafseer({ reciter: () => $('reciter').value });
let bell = null; // the notifications bell, set up once reminders are
const ask = initAsk({ onBadge: (n, list) => { $('moreAskBadge').hidden = !n; $('moreAskBadge').textContent = n ? `${n} new` : ''; $('tabAskDot').hidden = !n; bell?.setAnswers(list); } });
const masjids = initMasjids();
let home = null;
let nav = null; // going back (nav.js), set up once the first page is shown
let shown = '';
function showTab(name, { fromHistory = false } = {}) {
  if (name === 'today') name = 'home'; // the old Today tab is now part of Home
  if (nav && !fromHistory && name !== shown) nav.pushed(name);
  shown = name;
  for (const t of TABS) $(`tab-${t}`).hidden = t !== name;
  $('progress').hidden = name !== 'recite';
  const lit = UNDER_MORE.includes(name) ? 'more' : name === 'prayer' ? 'home' : name;
  for (const b of document.querySelectorAll('.tabbar button')) {
    if (b.dataset.tab === lit) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('backBtn').hidden = name === 'home'; // every page but Home has a way back
  document.body.dataset.tab = name;
  store.set('tab', name);
  if (name === 'home') home?.render();
  if (name === 'dhikr') dhikr.show();
  if (name === 'adhkar') adhkarPage.show();
  if (name === 'tafseer') tafseer.show();
  if (name === 'ask') ask.show();
  if (name === 'masjids') masjids.show();
  window.scrollTo(0, 0);
}
for (const b of document.querySelectorAll('.tabbar button')) b.onclick = () => showTab(b.dataset.tab);
$('backBtn').onclick = () => nav ? nav.back(shown) : showTab(UNDER_MORE.includes(shown) ? 'more' : 'home');
function goTo_(tab, anchor) {
  showTab(tab);
  if (anchor) requestAnimationFrame(() => $(anchor)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }));
}
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => goTo_(b.dataset.go, b.dataset.to);
$('moreShare').onclick = () => shareApp();
$('brand').onclick = () => showTab('home');
$('profileBtn').onclick = () => showTab('profile');
// The Daily Ayah, from the top bar: a sheet over the page; going on to practise it closes the sheet.
const closeDaily = () => { $('dailySheet').hidden = true; document.body.classList.remove('sheet-open'); };
$('dailyBtn').onclick = () => { $('dailySheet').hidden = false; document.body.classList.add('sheet-open'); };
$('dailyClose').onclick = closeDaily;
$('dailySheet').addEventListener('click', (e) => { if (e.target === $('dailySheet')) closeDaily(); });
$('dailyPractise').addEventListener('click', closeDaily);
$('settingsReading').onclick = () => { showTab('recite'); $('readingBtn').click(); };
$('openTafseer').onclick = () => { const c = chosen(); tafseer.open(c.surah, c.ayah); showTab('tafseer'); };

/** Moves to an ayah (surah and ayah numbers). */
function goTo(surah, ayah) {
  $('surah').value = surah;
  fillAyat();
  $('ayah').value = ayah;
  store.set('surah', surah); store.set('ayah', ayah);
  refreshAyah();
}

// ---- The ayah picker and the recitation settings (bottom sheets) ----------------------------------------------------

const recentAyat = () => { try { return JSON.parse(localStorage.getItem('recentAyat')) ?? []; } catch { return []; } };
function remember(surah, ayah) { try { localStorage.setItem('recentAyat', JSON.stringify(pushRecent(recentAyat(), { surah, ayah }))); } catch { /* ok */ } }
function openSheet(id, focus) { $(id).hidden = false; document.body.classList.add('sheet-open'); focus?.focus({ preventScroll: true }); }
function closeSheet(id) { $(id).hidden = true; document.body.classList.remove('sheet-open'); }
function listSurahs() {
  const { surah } = chosen();
  $('surahList').replaceChildren(...searchSurahs($('surahSearch').value).map((x) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = `surah-row${x.n === surah ? ' current' : ''}`;
    b.innerHTML = '<span class="sr-n"></span><span class="sr-name"></span><small></small>';
    b.querySelector('.sr-n').textContent = x.n;
    b.querySelector('.sr-name').textContent = x.name;
    b.querySelector('small').textContent = `${x.ayat} ayat`;
    b.onclick = () => pickSurah(x.n);
    li.append(b);
    return li;
  }));
}
function pickSurah(n) {
  const [name, count] = SURAHS[n - 1];
  if (count === 1) { choose(n, 1); return; }
  $('pickSurahStep').hidden = true;
  $('pickAyahStep').hidden = false;
  $('pickSurahName').textContent = `${n}. ${name}: choose the ayah`;
  const { surah, ayah } = chosen();
  $('ayahGrid').replaceChildren(...Array.from({ length: count }, (_, i) => {
    const b = Object.assign(document.createElement('button'), { textContent: i + 1, className: n === surah && i + 1 === ayah ? 'current' : '' });
    b.onclick = () => choose(n, i + 1);
    return b;
  }));
  $('ayahSheet').querySelector('.overlay-card').scrollTop = 0;
}
function choose(surah, ayah) { goTo(surah, ayah); remember(surah, ayah); closeSheet('ayahSheet'); }
function openPicker() {
  $('surahSearch').value = '';
  $('pickSurahStep').hidden = false;
  $('pickAyahStep').hidden = true;
  const recent = recentAyat();
  $('recentAyat').replaceChildren(...(recent.length ? [Object.assign(document.createElement('span'), { className: 'chips-label', textContent: 'Recent' })] : []),
    ...recent.map(({ surah, ayah }) => {
      const b = Object.assign(document.createElement('button'), { className: 'chip', textContent: `${SURAHS[surah - 1][0]} ${surah}:${ayah}` });
      b.onclick = () => choose(surah, ayah);
      return b;
    }));
  listSurahs();
  openSheet('ayahSheet');
  $('ayahSheet').querySelector('.surah-row.current')?.scrollIntoView({ block: 'center' });
}
$('ayahPicker').onclick = openPicker;
$('surahSearch').oninput = listSurahs;
$('surahSearch').onkeydown = (e) => { if (e.key === 'Enter') { const first = searchSurahs($('surahSearch').value)[0]; if (first) pickSurah(first.n); } };
$('pickBack').onclick = () => { $('pickSurahStep').hidden = false; $('pickAyahStep').hidden = true; };
$('ayahSheetClose').onclick = () => closeSheet('ayahSheet');
$('ayahSheet').onclick = (e) => { if (e.target === $('ayahSheet')) closeSheet('ayahSheet'); };
$('reciteSettingsBtn').onclick = () => openSheet('reciteSettings');
// Reading: text size (A− / A+) and translations on or off, for every Quran text in the app.
function renderReading() {
  applyReading(reading);
  $('sizeLabel').textContent = sizeLabel(reading);
  $('sizeDown').disabled = reading.size === 0;
  $('sizeUp').disabled = reading.size === SIZES.length - 1;
  $('showTranslation').checked = reading.translation;
}
const setReading = (r) => { reading = r; saveReading(r); renderReading(); };
$('sizeDown').onclick = () => setReading(stepSize(reading, -1));
$('sizeUp').onclick = () => setReading(stepSize(reading, 1));
$('showTranslation').onchange = () => setReading({ ...reading, translation: $('showTranslation').checked });
$('readingBtn').onclick = () => { openSheet('reciteSettings'); $('readingHead').scrollIntoView({ block: 'start' }); };
renderReading();
for (const id of ['reciteSettingsClose', 'reciteSettingsDone']) $(id).onclick = () => closeSheet('reciteSettings');
$('reciteSettings').onclick = (e) => { if (e.target === $('reciteSettings')) closeSheet('reciteSettings'); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheet('ayahSheet'); closeSheet('reciteSettings'); } });

function step(delta) {
  let { surah, ayah } = chosen();
  ayah += delta;
  if (ayah < 1) { if (surah === 1) return; surah -= 1; ayah = SURAHS[surah - 1][1]; }
  if (ayah > SURAHS[surah - 1][1]) { if (surah === 114) return; surah += 1; ayah = 1; }
  goTo(surah, ayah);
}

let textRequest = 0;
async function refreshAyah() {
  const { surah, ayah } = chosen();
  $('ayahRef').textContent = `${SURAHS[surah - 1][0]} ${surah}:${ayah}`;
  const on = marks.has(surah, ayah);
  setIcon($('bookmark'), on ? 'star-fill' : 'star');
  $('bookmark').classList.toggle('on', on);
  $('bookmark').setAttribute('aria-pressed', String(on));
  $('ayahClear').hidden = !practice.isClear(surah, ayah);
  $('prevAyah').disabled = surah === 1 && ayah === 1;
  $('nextAyah').disabled = surah === 114 && ayah === SURAHS[113][1];
  const req = ++textRequest;
  const loading = (on) => { for (const id of ['ayahArabic', 'ayahTranslation']) { $(id).classList.toggle('skeleton', on); $(id).setAttribute('aria-busy', String(on)); } };
  $('ayahArabic').textContent = '';
  $('ayahTranslation').textContent = '';
  loading(true);
  try {
    const t = await ayahText(surah, ayah);
    if (req !== textRequest) return;
    loading(false);
    $('ayahArabic').textContent = t.arabic;
    $('ayahTranslation').textContent = t.translation;
  } catch {
    if (req !== textRequest) return;
    loading(false);
    $('ayahArabic').textContent = '';
    $('ayahTranslation').textContent = 'The ayah text could not be loaded (no connection?).';
  }
}

function showProgress() {
  const { streak, today, clear } = practice.summary();
  // Only what there is to celebrate: no row of zeros on the first day.
  const chips = [
    streak > 0 && ['flame', `${streak}-day streak`],
    today > 0 && ['mic', `${today} take${today === 1 ? '' : 's'} today`],
    clear > 0 && ['check', `${clear} ${clear === 1 ? 'ayah' : 'ayat'} clear`],
  ].filter(Boolean);
  const goal = dailyGoal();
  if (goal) chips.unshift(['target', `${Math.min(today, goal)}/${goal} today${today >= goal ? ' ✓' : ''}`]);
  $('progress').replaceChildren(...chips.map(([name, text]) => { const s = document.createElement('span'); setIcon(s, name, text); return s; }));
}

function renderBookmarks() {
  const list = marks.all();
  $('bookmarkCount').textContent = list.length;
  $('noBookmarks').hidden = list.length > 0;
  $('bookmarkList').replaceChildren(...list.map(({ surah, ayah }) => {
    const li = document.createElement('li');
    const go = Object.assign(document.createElement('button'), { className: 'go', textContent: `${SURAHS[surah - 1][0]} ${surah}:${ayah}` });
    go.onclick = () => { goTo(surah, ayah); $('compare').scrollIntoView({ behavior: scrollBehavior() }); };
    const del = Object.assign(document.createElement('button'), { className: 'icon-only' });
    setIcon(del, 'trash');
    del.setAttribute('aria-label', 'Remove bookmark');
    del.onclick = () => { marks.remove(surah, ayah); renderBookmarks(); refreshAyah(); };
    li.append(go, del);
    return li;
  }));
}

$('prevAyah').onclick = () => step(-1);
$('nextAyah').onclick = () => step(1);
$('bookmark').onclick = () => {
  const { surah, ayah } = chosen();
  marks.toggle(surah, ayah);
  renderBookmarks();
  refreshAyah();
};

// Listen from here: each ayah `repeat` times, to the end of the surah, following along in the text.
let listening = null;
$('repeat').value = store.get('repeat', '1');
$('repeat').onchange = () => store.set('repeat', $('repeat').value);

function stopListening() {
  if (!listening) return;
  listening.stopped = true;
  listening = null;
  setIcon($('listen'), 'headphones', 'Listen from here');
  $('ayahArabic').classList.remove('playing');
  endFollow();
  stopPlayer();
}

// Follow along: while "Listen from here" plays, the card shows the ayat as a reading view, the one being recited
// highlighted and kept in view. Tapping an ayah plays from there.
function startFollow() {
  $('follow').replaceChildren();
  $('follow').hidden = false;
  $('compare').classList.add('following');
}
function endFollow() {
  $('follow').hidden = true;
  $('follow').replaceChildren();
  $('compare').classList.remove('following');
}
function followAyah(surah, ayah) {
  const list = $('follow');
  const id = `f-${surah}-${ayah}`;
  let li = document.getElementById(id);
  if (!li) {
    li = Object.assign(document.createElement('li'), { id, className: 'follow-ayah' });
    li.innerHTML = '<p class="follow-ar ayah-arabic" dir="rtl" lang="ar">…</p><p class="follow-tr ayah-translation"></p><span class="follow-ref"></span>';
    li.querySelector('.follow-ref').textContent = `${surah}:${ayah}`;
    li.onclick = () => { stopListening(); goTo(surah, ayah); $('listen').click(); };
    list.append(li);
    ayahText(surah, ayah).then((t) => {
      li.querySelector('.follow-ar').textContent = `${t.arabic} ﴿${ayah.toLocaleString('ar-EG')}﴾`;
      li.querySelector('.follow-tr').textContent = t.translation;
    }).catch(() => { li.querySelector('.follow-ar').textContent = ''; li.querySelector('.follow-tr').textContent = 'The text could not be loaded.'; });
  }
  for (const x of list.children) x.classList.toggle('now', x === li);
  li.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
  // The next ayah's text, ready before it is reached.
  if (ayah < SURAHS[surah - 1][1]) ayahText(surah, ayah + 1).catch(() => {});
}

$('listen').onclick = () => {
  if (listening) return stopListening();
  stopAll();
  unlock(); // inside the tap, for iOS
  const run = { stopped: false };
  listening = run;
  setIcon($('listen'), 'stop', 'Stop');
  startFollow();
  let { surah, ayah } = chosen();
  const repeat = Number($('repeat').value) || 1;
  let round = 1;
  const next = () => {
    if (run.stopped) return;
    goTo(surah, ayah);
    $('ayahArabic').classList.add('playing');
    followAyah(surah, ayah);
    status(`Listening: ${SURAHS[surah - 1][0]} ${surah}:${ayah}${repeat > 1 ? ` (${round} of ${repeat})` : ''}`);
    playUrl(ayahAudioUrl($('reciter').value, surah, ayah), (err) => {
      if (run.stopped) return;
      if (err) { status(`Could not play: ${err.message ?? err}`); return stopListening(); }
      if (round < repeat) { round++; return next(); }
      round = 1;
      if (ayah >= SURAHS[surah - 1][1]) { status('Finished the surah.'); return stopListening(); }
      ayah++;
      next();
    });
  };
  next();
};

// ---- Start -------------------------------------------------------------------------------------------------------

/** Development builds only: a sample clip with no microphone, its final text and the SDK's diagnosis. */
async function sampleRun() {
  const clip = model.sampleClips[0];
  if (!clip) return console.log('QuranLabSample: this model has no sample clips');
  const text = await take(clip);
  const diagnosis = await client.diagnose();
  console.log(`QuranLabSample heard (${clip.name}): ${text}`);
  console.log(`QuranLabDiagnose: ${JSON.stringify(diagnosis)}`);
  document.body.dataset.sampleText = text;
  document.body.dataset.diagnosis = JSON.stringify(diagnosis);
}

$('recite').onclick = () => take(); // the microphone needs a tap
showProgress();
renderBookmarks();
refreshAyah();
// First visit: the landing page; afterwards, the last tab used.
const firstVisit = store.get('seenLanding', '0') !== '1';
let hadSetup = false; try { hadSetup = localStorage.getItem('setup') !== null; } catch { /* private mode */ }
const returning = !firstVisit && !hadSetup; // used the app before first-run setup existed
store.set('seenLanding', '1');
const lastTab = store.get('tab', 'home') === 'today' ? 'home' : store.get('tab', 'home');
showTab(firstVisit ? 'welcome' : (TABS.includes(lastTab) && lastTab !== 'welcome' ? lastTab : 'home'));
nav = initNav({ showTab, fallback: (page) => (UNDER_MORE.includes(page) ? 'more' : 'home') });
nav.first(shown);
today = initToday({
  openAyah: (surah, ayah) => { goTo(surah, ayah); showTab('recite'); },
  play: (button, surah, ayah, reciter) => playOn(button, (done) => playUrl(ayahAudioUrl(reciter, surah, ayah), done)),
  marks,
  review: revisions,
  reciter: () => $('reciter').value,
  onBookmarksChanged: () => { renderBookmarks(); refreshAyah(); },
});
initQibla();
const adhkar = initAdhkar({
  dayFor: (d) => today.dayFor(d),
  beforePlay: () => stopAll(),
  onAlarmSettings: () => { showTab('reminders'); reminders.openSettings('adhkar'); },
});
$('featureAdhkar').onclick = () => showTab('adhkar');
const reminders = initReminders({
  dayFor: (d) => today.dayFor(d),
  onAdhkar: (set) => adhkar.open(set),
  // Medium salat reminders: a take of the ayah shown, through the same path as Recite (call inside the tap).
  reciteAyah: (surah, ayah) => { goTo(surah, ayah); return take(); },
});
onLocation(() => reminders.sync());
let support = null;
profile = initProfile({
  onChange: () => {
    // Synced data or a new profile: refresh everything that reads it.
    if (RECITERS.some(([id]) => id === store.get('reciter'))) $('reciter').value = store.get('reciter');
    renderBookmarks(); refreshAyah(); showProgress(); today?.renderReview(); today?.renderPrayers(); reminders.sync();
    support?.render(); home?.render(); ask.check();
    gate.check(); // signed in: the app opens; signed out or account deleted: back to the sign-up page
    if (signedIn()) returnAfterSignIn(); // to the masjid page or desk that asked for it
    showDeskRow();
  },
});
// Without an account server (a local build with no VITE_PUSH_URL) there is no way to sign up, so the gate stays open.
// Muftis and the team see a way to their desk in More; nobody else does.
async function showDeskRow() {
  const row = $('moreDesk');
  if (!signedIn() || !accountsAvailable()) { row.hidden = true; return; }
  try {
    const me = await qa.me();
    const roleName = me.role === 'super' ? 'Super admin' : me.role === 'admin' ? 'Admin' : '';
    row.hidden = !(me.mufti?.active || me.role);
    $('moreDeskNote').textContent = [roleName, me.mufti?.active ? 'Mufti' : ''].filter(Boolean).join(' · ') + (me.role ? ': questions, muftis and the team' : ': your questions to answer');
  } catch { row.hidden = true; }
}
const gate = initGate({ signedIn: () => !accountsAvailable() || signedIn(), firstTime: firstVisit });
gate.check();
showDeskRow();
bell = initBell({
  reminders,
  refreshAnswers: async () => { await ask.check(); return null; },
  go: (where, detail) => {
    if (where === 'ask') { showTab('ask'); if (detail) ask.open(detail); }
    else if (where === 'prayer') showTab('prayer');
    else if (where === 'water') goTo_('reminders', 'waterCard');
    else if (where === 'adhkar') showTab('adhkar');
    else showTab('reminders');
  },
});
ask.check(); // a new answer shows on the bell, the Ask tab and More
support = initSupport({ onChange: () => profile.render() });
home = initHome({
  dayFor: (d) => today.dayFor(d),
  practice,
  review: revisions,
  goal: () => dailyGoal(),
  recite: (surah, ayah) => { goTo(surah, ayah); showTab('recite'); },
  open: (id, set) => {
    if (id === 'adhkar') adhkar.open(set);
    else if (id === 'review') goTo_('recite', 'reviewCard');
    else if (id === 'goal') showTab('recite');
    else if (id === 'water') goTo_('reminders', 'waterCard');
  },
  onWater: () => reminders.renderWater?.(),
  onLocation: () => { showTab('settings'); $('useLocation').click(); },
  onPrayer: () => showTab('prayer'),
});
onLocation(() => home.render());
setup = initSetup({
  returning,
  reminders,
  dayFor: (d) => today.dayFor(d),
  showTab,
  onGoal: () => { showProgress(); home.render(); },
});
if (support.fromCheckout) showTab('support');
showProgress();
for (const id of ['method', 'asrSchool']) $(id).addEventListener('change', () => reminders.sync());
initStudio({ onBeforeRecord: () => !session }).catch((e) => console.log('studio:', e));
$('stop').onclick = () => stopTake();

gate.hideSplash(); // the app is ready to use; the recitation model keeps loading behind it
try {
  client = await TajweedClient.create({ key: import.meta.env.VITE_QURANLAB_KEY });
  await client.prefetch(); // download the model at first visit, before the first tap
  model = await client.model();
  $('recite').disabled = false;
  $('recite').classList.remove('loading');
  status('Tap Recite and recite the ayah you chose.');
  model.reference?.fetch().catch(() => {}); // the ayah table, ahead of the first check
  if (import.meta.env.DEV) {
    $('sample').hidden = false;
    $('sample').onclick = () => sampleRun();
    const q = new URLSearchParams(location.search);
    if (q.has('quranlab-sample')) await sampleRun();
    if (q.has('engine-check')) {
      const { liveCheck } = await import('./feedback/livecheck.js');
      const result = await liveCheck(model);
      console.log(`QuranLabEngineCheck: ${JSON.stringify(result)}`);
      document.body.dataset.engineCheck = JSON.stringify(result);
    }
  }
} catch (e) {
  $('recite').classList.remove('loading');
  status(describe(e));
  document.body.dataset.error = describe(e);
  console.log(`QuranLabError: ${describe(e)}`);
  if (client) console.log(`QuranLabDiagnose: ${JSON.stringify(await client.diagnose())}`);
}
