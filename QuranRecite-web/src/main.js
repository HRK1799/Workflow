// Quran Recite: runs Quran Lab's TajweedFormer model in the learner's browser. The SDK hears the recitation and
// reports what it heard; this page shows that output and judges nothing. The learner can play their take back
// with voice effects, hear the same ayah by a published reciter, and (when set up) hear it in a generic AI voice.
import { TajweedClient } from '@quran-lab/tajweedformer';
import { tokensToArabic } from './arabic.js';
import { audioContext, startMicrophone, playSamples } from './mic.js';
import { EFFECTS, applyEffect, hallImpulse } from './effects.js';
import { SURAHS, RECITERS, ayahAudioUrl } from './quran.js';
import { VOICE_URL, convertVoice } from './voice.js';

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
/** The last take from the microphone, on this device only: { samples, sampleRate, effects: Map, aiUrl }. */
let lastTake = null;

function setBusy(busy) {
  $('recite').hidden = busy;
  $('stop').hidden = !busy;
}

/** One take from the microphone, or from a sample clip. The microphone take ends after 1.5 s of silence or on Stop. */
async function take(clip) {
  if (!model || session) return;
  if (!clip) audioContext(); // inside the tap: iOS only starts audio from a user gesture
  stopPlayback();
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
    if (samples.length > 0) {
      lastTake = { samples, sampleRate: mic.sampleRate, effects: new Map(), aiUrl: null };
      $('take').hidden = false;
    }
    mic = null;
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

// ---- Playback ----------------------------------------------------------------------------------------------------

let stopCurrent = null;
let reverb = null;

function stopPlayback() {
  stopCurrent?.();
  stopCurrent = null;
  resetLabels();
}

function resetLabels() {
  $('playTake').textContent = '▶ Play';
  $('playReciter').textContent = '▶ Play reciter';
  $('playAi').textContent = '▶ AI voice';
}

function playing(button, stop) {
  stopCurrent = stop;
  button.textContent = '■ Stop';
}

$('playTake').onclick = async () => {
  if (stopCurrent) return stopPlayback();
  if (!lastTake) return;
  const ctx = audioContext();
  const effect = $('effect').value;
  store.set('effect', effect);
  let samples = lastTake.effects.get(effect);
  if (!samples) {
    status('Preparing…');
    await new Promise((r) => setTimeout(r, 30)); // let the status show before the work
    samples = applyEffect(lastTake.samples, effect, lastTake.sampleRate);
    lastTake.effects.set(effect, samples);
    status('Tap Recite for another take.');
  }
  if (EFFECTS[effect].echo) reverb ??= hallImpulse(ctx);
  const stop = playSamples(samples, lastTake.sampleRate, {
    reverb: EFFECTS[effect].echo ? reverb : null,
    onEnded: () => { if (stopCurrent === stop) { stopCurrent = null; resetLabels(); } },
  });
  playing($('playTake'), stop);
};

const reciterAudio = new Audio();
reciterAudio.preload = 'none';

$('playReciter').onclick = () => {
  if (stopCurrent) return stopPlayback();
  const surah = Number($('surah').value);
  const ayah = Number($('ayah').value);
  const reciter = $('reciter').value;
  store.set('surah', surah); store.set('ayah', ayah); store.set('reciter', reciter);
  reciterAudio.src = ayahAudioUrl(reciter, surah, ayah);
  reciterAudio.play().catch((e) => { status(`Could not play the recording: ${e.message}`); resetLabels(); stopCurrent = null; });
  const stop = () => { reciterAudio.pause(); reciterAudio.currentTime = 0; };
  reciterAudio.onended = () => { if (stopCurrent === stop) { stopCurrent = null; resetLabels(); } };
  playing($('playReciter'), stop);
};

// ---- Option C: a generic AI voice --------------------------------------------------------------------------------

const aiAudio = new Audio();

if (VOICE_URL) {
  $('ai').hidden = false;
  $('playAi').onclick = async () => {
    if (stopCurrent) return stopPlayback();
    if (!lastTake) return;
    if (!lastTake.aiUrl) {
      const ok = window.confirm('This sends your take to an AI voice service to re-voice it in a generic synthetic voice. Your recording leaves this phone for that. Continue?');
      if (!ok) return;
      $('playAi').disabled = true;
      status('Making the AI voice…');
      try {
        lastTake.aiUrl = URL.createObjectURL(await convertVoice(lastTake.samples, lastTake.sampleRate));
        status('Tap Recite for another take.');
      } catch (e) {
        status(describe(e));
        $('playAi').disabled = false;
        return;
      }
      $('playAi').disabled = false;
    }
    aiAudio.src = lastTake.aiUrl;
    aiAudio.play();
    const stop = () => { aiAudio.pause(); aiAudio.currentTime = 0; };
    aiAudio.onended = () => { if (stopCurrent === stop) { stopCurrent = null; resetLabels(); } };
    playing($('playAi'), stop);
  };
}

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

$('effect').replaceChildren(...Object.entries(EFFECTS).map(([k, e]) => option(k, e.label)));
$('effect').value = store.get('effect', 'normal') in EFFECTS ? store.get('effect', 'normal') : 'normal';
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
