// Quran Recite: runs Quran Lab's TajweedFormer model in the learner's browser. The SDK hears the recitation and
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
  stopPlayback();
  stopPlayer();
}

/** Plays through the shared player and shows ■ Stop on the button until it ends. */
function playOn(button, start) {
  if (playingButton === button) { stopAll(); return; }
  stopAll();
  unlock(); // inside the tap, for iOS
  const idle = button.textContent;
  playingButton = button;
  button.textContent = '■ Stop';
  const done = (err) => {
    if (playingButton === button) playingButton = null;
    button.textContent = idle;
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
  if (check && heads && samples?.length) await showLog({ heads, context, surah, ayah, samples, sampleRate: rate });
  return finalText;
}

async function stopTake() {
  await session?.finish().catch(() => {});
  mic?.stop();
}

document.addEventListener('visibilitychange', () => { if (document.hidden && mic) stopTake(); });

// ---- The correction log ------------------------------------------------------------------------------------------

async function showLog({ heads, context, surah, ayah, samples, sampleRate }) {
  const why = cannotJudge(model);
  $('log').hidden = false;
  $('logEntries').replaceChildren();
  checked = { surah, ayah, samples, sampleRate };
  const where = `${SURAHS[surah - 1][0]} ${surah}:${ayah}`;
  if (why) { $('logSummary').textContent = why; return; }
  $('logSummary').textContent = `Checking your take of ${where}…`;
  await new Promise((r) => setTimeout(r, 30)); // let the status show before the work
  try {
    await model.reference.fetch();
    const ref = await model.reference.units(surah, ayah);
    const names = Array.from({ length: model.tokens.count }, (_, id) => model.tokens.name(id));
    const { entries } = correctionLog({ heads, calibration: model.calibration.json, context, ref, names });
    if (!entries.length) {
      $('logSummary').innerHTML = '<span class="log-ok">✓ No differences found</span> in the letters and vowels of ';
      $('logSummary').append(`${where}.`);
      return;
    }
    $('logSummary').textContent = `${entries.length} place${entries.length > 1 ? 's' : ''} in ${where} where the model heard something other than what the ayah has:`;
    for (const e of entries) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="log-what"></span>
        <div class="log-words"><span>The ayah has</span><span lang="ar" dir="rtl" class="log-expected"></span>
        <span>The model heard</span><span lang="ar" dir="rtl" class="log-heard"></span></div>`;
      li.querySelector('.log-what').textContent = `Word ${e.word}: ${e.what}`;
      li.querySelector('.log-expected').textContent = e.expected;
      li.querySelector('.log-heard').textContent = e.heard;
      $('logEntries').append(li);
    }
  } catch (e) {
    $('logSummary').textContent = `Could not check this take: ${describe(e)}`;
  }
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
$('surah').onchange = () => { $('ayah').value = 1; fillAyat(); store.set('surah', $('surah').value); store.set('ayah', 1); };
$('ayah').onchange = () => store.set('ayah', $('ayah').value);
$('reciter').onchange = () => store.set('reciter', $('reciter').value);
try { $('checkTake').checked = store.get('checkTake', '1') === '1'; } catch { /* default on */ }
$('checkTake').onchange = () => store.set('checkTake', $('checkTake').checked ? '1' : '0');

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
initStudio({ onBeforeRecord: () => !session }).catch((e) => console.log('studio:', e));
$('stop').onclick = () => stopTake();

try {
  client = await TajweedClient.create({ key: import.meta.env.VITE_QURANLAB_KEY });
  await client.prefetch(); // download the model at first visit, before the first tap
  model = await client.model();
  $('recite').disabled = false;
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
  status(describe(e));
  document.body.dataset.error = describe(e);
  console.log(`QuranLabError: ${describe(e)}`);
  if (client) console.log(`QuranLabDiagnose: ${JSON.stringify(await client.diagnose())}`);
}
