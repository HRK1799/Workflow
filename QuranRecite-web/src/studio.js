// The recording studio: record (with or without the model listening), keep recordings on the phone, change the
// voice (pitch, speed, echo, presets), preview it and save it as an audio file. Everything here runs on the device.
import { audioContext, startMicrophone, renderVoice, bufferToWav } from './mic.js';
import { unlock, playBlob, playUrl, stopPlayer, setAudioSession } from './player.js';
import { modifyVoice, PRESETS, hallImpulse } from './effects.js';
import { saveRecording, listRecordings, deleteRecording } from './recordings.js';
import { VOICE_URL, convertVoice } from './voice.js';
import { setIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const MAX_RECORD_SECONDS = 300;

let recordings = [];
let selected = null;
let stopCurrent = null;
let recorder = null;
/** The last render, reused while the settings stay the same: { key, buffer }. */
let rendered = null;
const impulse = (ctx) => hallImpulse(ctx);

const settings = () => ({
  semitones: Number($('pitch').value),
  speed: Number($('speed').value),
  echo: Number($('echo').value) / 100,
});

function label(rec) {
  const d = new Date(rec.createdAt);
  const time = d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const secs = Math.round(rec.samples.length / rec.sampleRate);
  return `${time} · ${secs}s${rec.kind === 'record' ? ' · recording' : ''}`;
}

export function stopPlayback() {
  const stop = stopCurrent;
  stopCurrent = null;
  stop?.();
  for (const b of document.querySelectorAll('[data-playing]')) {
    b.innerHTML = b.dataset.idle;
    delete b.dataset.playing;
  }
}

function markPlaying(button, stop) {
  stopCurrent = stop;
  button.dataset.idle ??= button.innerHTML;
  button.dataset.playing = '1';
  setIcon(button, 'stop', button.classList.contains('icon-only') ? '' : 'Stop');
}

function renderList() {
  const list = $('recordings');
  list.replaceChildren();
  $('noRecordings').hidden = recordings.length > 0;
  for (const rec of recordings) {
    const li = document.createElement('li');
    li.className = rec === selected ? 'selected' : '';
    const info = document.createElement('button');
    info.className = 'rec-info';
    info.innerHTML = `<span class="rec-time"></span><span class="rec-heard" dir="rtl" lang="ar"></span>`;
    info.querySelector('.rec-time').textContent = label(rec);
    info.querySelector('.rec-heard').textContent = rec.heard;
    info.onclick = () => select(rec);
    const play = document.createElement('button');
    play.className = 'icon-only';
    setIcon(play, 'play');
    play.dataset.idle = play.innerHTML;
    play.setAttribute('aria-label', 'Play original');
    play.onclick = () => {
      if (stopCurrent) return stopPlayback();
      unlock(); // inside the tap, for iOS
      renderVoice(rec.samples, rec.sampleRate, 0).then((buf) => {
        const stop = playBlob(bufferToWav(buf), () => { if (stopCurrent === stop) stopPlayback(); });
        markPlaying(play, stop);
      });
    };
    const del = document.createElement('button');
    del.className = 'icon-only';
    setIcon(del, 'trash');
    del.setAttribute('aria-label', 'Delete');
    del.onclick = async () => {
      if (!window.confirm('Delete this recording from your phone?')) return;
      stopPlayback();
      await deleteRecording(rec.id);
      recordings = recordings.filter((r) => r !== rec);
      if (selected === rec) select(recordings[0] ?? null);
      renderList();
    };
    li.append(info, play, del);
    list.append(li);
  }
}

function select(rec) {
  stopPlayback();
  selected = rec;
  rendered = null;
  $('editor').hidden = !rec;
  if (rec) $('editing').textContent = label(rec);
  $('ai').hidden = !(rec && VOICE_URL);
  renderList();
}

function showValues() {
  const s = settings();
  $('pitchValue').textContent = `${s.semitones > 0 ? '+' : ''}${s.semitones}`;
  $('speedValue').textContent = `${s.speed.toFixed(2)}×`;
  $('echoValue').textContent = `${Math.round(s.echo * 100)}%`;
  for (const b of $('presets').children) b.classList.toggle('on', b.dataset.preset === presetOf(s));
}

function presetOf(s) {
  return Object.entries(PRESETS).find(([, p]) => p.semitones === s.semitones && p.speed === s.speed && p.echo === s.echo)?.[0];
}

async function renderSelected() {
  const s = settings();
  const key = JSON.stringify(s);
  if (rendered?.key === key) return rendered.buffer;
  $('studioStatus').textContent = 'Preparing the voice…';
  await new Promise((r) => setTimeout(r, 30)); // let the status show before the work
  const samples = modifyVoice(selected.samples, s, selected.sampleRate);
  const buffer = await renderVoice(samples, selected.sampleRate, s.echo, impulse);
  $('studioStatus').textContent = '';
  rendered = { key, buffer };
  return buffer;
}

/** Adds a take or recording to the list and opens it in the voice changer. */
export async function addRecording({ samples, sampleRate, heard, kind }) {
  if (!samples.length) return;
  const rec = await saveRecording({ samples, sampleRate, heard, kind });
  recordings.unshift(rec);
  select(rec);
}

export async function initStudio({ onBeforeRecord }) {
  // Presets and sliders.
  $('presets').replaceChildren(...Object.entries(PRESETS).map(([key, p]) => {
    const b = document.createElement('button');
    b.textContent = p.label;
    b.dataset.preset = key;
    b.onclick = () => {
      $('pitch').value = p.semitones;
      $('speed').value = p.speed;
      $('echo').value = Math.round(p.echo * 100);
      rendered = null;
      showValues();
    };
    return b;
  }));
  for (const id of ['pitch', 'speed', 'echo']) $(id).oninput = () => { rendered = null; showValues(); };
  showValues();

  $('preview').onclick = async () => {
    if (stopCurrent) return stopPlayback();
    if (!selected) return;
    unlock(); // inside the tap, for iOS
    const buffer = await renderSelected();
    const stop = playBlob(bufferToWav(buffer), () => { if (stopCurrent === stop) stopPlayback(); });
    markPlaying($('preview'), stop);
  };

  $('save').onclick = async () => {
    if (!selected) return;
    const buffer = await renderSelected();
    const s = settings();
    const name = `quran-recite-${new Date(selected.createdAt).toISOString().slice(0, 16).replace(/[:T]/g, '-')}${presetOf(s) && presetOf(s) !== 'original' ? `-${presetOf(s)}` : ''}.wav`;
    const file = new File([bufferToWav(buffer)], name, { type: 'audio/wav' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Quran Recite' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };

  // A recording without the model: the microphone only, until Stop (at most 5 minutes).
  $('record').onclick = async () => {
    if (recorder) return finishRecording();
    stopPlayback();
    stopPlayer();
    audioContext(); // inside the tap, for iOS
    if (onBeforeRecord && !onBeforeRecord()) return;
    setAudioSession('play-and-record');
    try {
      recorder = await startMicrophone(() => {});
      recorder.started = Date.now();
      setIcon($('record'), 'stop', 'Stop recording');
      $('record').classList.add('recording');
      recorder.timer = setInterval(() => {
        const s = Math.floor((Date.now() - recorder.started) / 1000);
        $('studioStatus').textContent = `Recording… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        if (s >= MAX_RECORD_SECONDS) finishRecording();
      }, 250);
    } catch (e) {
      recorder = null;
      $('studioStatus').textContent = e?.name === 'NotAllowedError'
        ? 'Allow the microphone for this site (Settings › Safari › Microphone).' : String(e?.message ?? e);
    }
  };

  async function finishRecording() {
    const r = recorder;
    recorder = null;
    clearInterval(r.timer);
    r.stop();
    setAudioSession('playback');
    setIcon($('record'), 'record', 'Record');
    $('record').classList.remove('recording');
    $('studioStatus').textContent = '';
    await addRecording({ samples: r.recording(), sampleRate: r.sampleRate, heard: '', kind: 'record' });
  }

  // Option C on the selected recording.
  const aiUrls = new Map();
  $('playAi').onclick = async () => {
    if (stopCurrent) return stopPlayback();
    if (!selected) return;
    unlock();
    if (!aiUrls.has(selected.id)) {
      const ok = window.confirm('This sends this recording to an AI voice service to re-voice it in a generic synthetic voice. Your recording leaves this phone for that. Continue?');
      if (!ok) return;
      $('playAi').disabled = true;
      $('studioStatus').textContent = 'Making the AI voice…';
      try {
        aiUrls.set(selected.id, URL.createObjectURL(await convertVoice(selected.samples, selected.sampleRate)));
        $('studioStatus').textContent = '';
      } catch (e) {
        $('studioStatus').textContent = String(e?.message ?? e);
        return;
      } finally {
        $('playAi').disabled = false;
      }
    }
    const stop = playUrl(aiUrls.get(selected.id), () => { if (stopCurrent === stop) stopPlayback(); });
    markPlaying($('playAi'), stop);
  };

  recordings = await listRecordings();
  select(recordings[0] ?? null);
}

export const isRecording = () => recorder !== null;
