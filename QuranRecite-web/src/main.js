// Quran Recite: runs Quran Lab's TajweedFormer model in the learner's browser. The SDK hears the recitation and
// reports what it heard; this page shows that output and judges nothing. Takes and recordings are kept on the
// phone, where the voice changer (studio.js) modifies them; the learner can also hear the same ayah by a reciter.
import { TajweedClient } from '@quran-lab/tajweedformer';
import { tokensToArabic } from './arabic.js';
import { audioContext, startMicrophone } from './mic.js';
import { SURAHS, RECITERS, ayahAudioUrl } from './quran.js';
import { initStudio, addRecording, stopPlayback, isRecording } from './studio.js';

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

// ---- Takes -----------------------------------------------------------------------------------------------------

let client;
let model;
let session = null;
let mic = null;

function setBusy(busy) {
  $('recite').hidden = busy;
  $('stop').hidden = !busy;
}

/** One take from the microphone, or from a sample clip. The microphone take ends after 1.5 s of silence or on Stop. */
async function take(clip) {
  if (!model || session || isRecording()) return;
  if (!clip) audioContext(); // inside the tap: iOS only starts audio from a user gesture
  stopPlayback();
  stopReciter?.();
  clear();
  setBusy(true);
  let finalText = '';
  try {
    if (clip) {
      status(`Playing sample clip ${clip.name}…`);
      session = await model.listen({ from: clip, pace: 'fast' });
    } else {
      status('Listening…');
      const rate = audioContext().sampleRate;
      session = model.session({ sampleRate: rate, endOnSilenceMs: 1500 });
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
    await session.finish().catch(() => {});
    status('Tap Recite for another take.');
  } catch (e) {
    status(e?.name === 'NotAllowedError' ? 'Allow the microphone for this site (Settings › Safari › Microphone).' : describe(e));
  }
  if (mic) {
    mic.stop();
    const samples = mic.recording();
    const heard = $('settled').textContent + $('tentative').textContent;
    const rate = mic.sampleRate;
    mic = null;
    if (samples.length > 0) await addRecording({ samples, sampleRate: rate, heard, kind: 'recite' }).catch(() => {});
  }
  session = null;
  setBusy(false);
  return finalText;
}

async function stopTake() {
  await session?.finish().catch(() => {});
  mic?.stop();
}

document.addEventListener('visibilitychange', () => { if (document.hidden && mic) stopTake(); });

// ---- Reciters ---------------------------------------------------------------------------------------------------

const reciterAudio = new Audio();
reciterAudio.preload = 'none';
let stopReciter = null;

function resetReciter() {
  stopReciter = null;
  $('playReciter').textContent = '▶ Play reciter';
}

$('playReciter').onclick = () => {
  if (stopReciter) { stopReciter(); return resetReciter(); }
  stopPlayback();
  const surah = Number($('surah').value);
  const ayah = Number($('ayah').value);
  const reciter = $('reciter').value;
  store.set('surah', surah); store.set('ayah', ayah); store.set('reciter', reciter);
  reciterAudio.src = ayahAudioUrl(reciter, surah, ayah);
  reciterAudio.play().catch((e) => { status(`Could not play the recording: ${e.message}`); resetReciter(); });
  stopReciter = () => { reciterAudio.pause(); reciterAudio.currentTime = 0; };
  reciterAudio.onended = resetReciter;
  $('playReciter').textContent = '■ Stop';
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
$('surah').onchange = () => { $('ayah').value = 1; fillAyat(); };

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
  status('Tap Recite and recite an ayah.');
  if (import.meta.env.DEV) {
    $('sample').hidden = false;
    $('sample').onclick = () => sampleRun();
    if (new URLSearchParams(location.search).has('quranlab-sample')) await sampleRun();
  }
} catch (e) {
  status(describe(e));
  document.body.dataset.error = describe(e);
  console.log(`QuranLabError: ${describe(e)}`);
  if (client) console.log(`QuranLabDiagnose: ${JSON.stringify(await client.diagnose())}`);
}
