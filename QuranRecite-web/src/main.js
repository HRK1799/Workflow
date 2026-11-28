// Quran Recite: runs Quran Lab's TajweedFormer model in the learner's browser. The SDK hears the recitation and
// reports what it heard; this page shows that output as it is and judges nothing.
import { TajweedClient } from '@quran-lab/tajweedformer';
import { tokensToArabic } from './arabic.js';

const $ = (id) => document.getElementById(id);
const status = (text) => { $('status').textContent = text; };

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

const describe = (e) => (e && e.code ? `${e.code}: ${e.fix ?? e.message}` : String(e));

let client;
let model;
let session = null;

/** One take: the microphone (from undefined) or a sample clip. Ends after 1.5 s of silence, on Stop, or when the page is hidden. */
async function take(from) {
  if (!model || session) return;
  clear();
  $('recite').hidden = true;
  $('stop').hidden = false;
  status(from ? `Playing sample clip ${from.name}…` : 'Listening…');
  let finalText = '';
  try {
    session = await model.listen(from ? { from, pace: 'fast' } : { endOnSilenceMs: 1500 });
    for await (const chunk of session.chunks) {
      show(chunk.decoded);
      if (chunk.decoded.isFinal) finalText = chunk.decoded.text;
    }
    await session.finish().catch(() => {});
    status('Tap Recite for another take.');
  } catch (e) {
    status(describe(e));
  }
  session = null;
  $('recite').hidden = false;
  $('stop').hidden = true;
  return finalText;
}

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
$('stop').onclick = () => session?.finish().catch(() => {});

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
