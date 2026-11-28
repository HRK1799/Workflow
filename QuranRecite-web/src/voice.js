// Option C: a generic AI voice (a stock synthetic voice, never a real reciter's). Only when the learner taps it,
// and after they agree, the take is sent to the app's own voice proxy (QuranRecite-voice), which calls the AI voice
// service and returns the converted audio. Off unless VITE_VOICE_URL is set at build time.
import { encodeWav } from './mic.js';

export const VOICE_URL = import.meta.env.VITE_VOICE_URL || '';
export const MAX_SECONDS = 60;

/** Converts the take; returns an audio Blob. Downsampled to 16 kHz first to keep the upload small. */
export async function convertVoice(samples, sampleRate) {
  const target = 16000;
  const ratio = sampleRate / target;
  const n = Math.min(Math.floor(samples.length / ratio), target * MAX_SECONDS);
  const small = new Float32Array(n);
  for (let i = 0; i < n; i++) small[i] = samples[Math.floor(i * ratio)];
  const res = await fetch(VOICE_URL, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: encodeWav(small, target) });
  if (!res.ok) throw new Error(`AI voice failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.blob();
}
