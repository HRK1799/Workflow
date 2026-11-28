// One audio player for everything the app plays (your recordings, changed voices, reciters, the AI voice).
// On iPhone, Web Audio output after a microphone take can go to the quiet earpiece or be silenced by the ring/silent
// switch, and a sound started after a wait can lose the tap's permission to play. So: a plain <audio> element,
// unlocked inside the tap, and the page's audio session set back to "playback" before it plays.
import { encodeWav } from './mic.js';

const el = new Audio();
el.preload = 'auto';
el.setAttribute('playsinline', '');
const SILENCE = URL.createObjectURL(encodeWav(new Float32Array(1600), 16000));
let objectUrl = null;
let onStop = null;

/** Safari's Audio Session API (iOS 16.4+): 'playback' after recording, 'play-and-record' while recording. */
export function setAudioSession(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not supported */ }
}

/** Call synchronously inside a tap, before any await: lets the player start later without another tap. */
export function unlock() {
  setAudioSession('playback');
  if (!el.src || el.src === SILENCE || el.paused) {
    el.src = SILENCE;
    el.play().catch(() => {});
  }
}

export function stopPlayer() {
  el.pause();
  const done = onStop;
  onStop = null;
  done?.();
}

/** Plays a URL; `onEnded` runs when it ends or is stopped. Returns a stop function. */
export function playUrl(url, onEnded) {
  stopPlayer();
  setAudioSession('playback');
  if (objectUrl && objectUrl !== url) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
  el.src = url;
  onStop = onEnded ?? null;
  el.onended = () => { const done = onStop; onStop = null; done?.(); };
  el.play().catch((e) => { const done = onStop; onStop = null; done?.(e); });
  return stopPlayer;
}

/** Plays a Blob (e.g. a WAV of a recording). */
export function playBlob(blob, onEnded) {
  const url = URL.createObjectURL(blob);
  const stop = playUrl(url, onEnded);
  objectUrl = url;
  return stop;
}
