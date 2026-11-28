// The app's own microphone: it feeds each block of samples to the model's Session and keeps a copy of the take on
// the device, in memory only, for playback. Nothing here sends audio anywhere.

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('quranrecite-tap', Tap);
`;

let context;

/** One AudioContext for the page, made or resumed inside the tap that needs it (iOS asks for that). */
export function audioContext() {
  context ??= new (window.AudioContext || window.webkitAudioContext)();
  if (context.state === 'suspended') context.resume();
  return context;
}

/**
 * Starts the microphone. `onSamples(Float32Array)` gets each block. Returns the sample rate, `stop()` and
 * `recording()` (the whole take so far, as one Float32Array).
 */
export async function startMicrophone(onSamples) {
  const ctx = audioContext();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const source = ctx.createMediaStreamSource(stream);
  const blocks = [];
  let length = 0;
  const take = (block) => {
    blocks.push(block);
    length += block.length;
    onSamples(block);
  };
  let node;
  if (ctx.audioWorklet) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    node = new AudioWorkletNode(ctx, 'quranrecite-tap');
    node.port.onmessage = (e) => take(e.data);
  } else {
    node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => take(e.inputBuffer.getChannelData(0).slice(0));
  }
  // The tap must reach the destination to keep running; a muted gain keeps the learner from hearing themselves.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(node).connect(mute).connect(ctx.destination);
  let stopped = false;
  return {
    sampleRate: ctx.sampleRate,
    stop() {
      if (stopped) return;
      stopped = true;
      for (const t of stream.getTracks()) t.stop();
      source.disconnect();
      node.disconnect();
      mute.disconnect();
    },
    recording() {
      const all = new Float32Array(length);
      let at = 0;
      for (const b of blocks) { all.set(b, at); at += b.length; }
      return all;
    },
  };
}

/** Plays mono samples, optionally through a hall reverb. Returns a function that stops it. */
export function playSamples(samples, sampleRate, { reverb = null, onEnded } = {}) {
  const ctx = audioContext();
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  if (reverb) {
    const convolver = ctx.createConvolver();
    convolver.buffer = reverb;
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    dry.gain.value = 0.7;
    wet.gain.value = 0.45;
    src.connect(dry).connect(ctx.destination);
    src.connect(convolver).connect(wet).connect(ctx.destination);
  } else {
    src.connect(ctx.destination);
  }
  src.onended = () => onEnded?.();
  src.start();
  return () => { try { src.stop(); } catch { /* already ended */ } };
}

/**
 * Renders a voice into an AudioBuffer: the modified samples, then `echo` (0 to 1) of a hall reverb mixed in, off
 * the real-time clock (OfflineAudioContext). The same buffer is played and saved, so what you hear is what you save.
 */
export async function renderVoice(samples, sampleRate, echo, impulse) {
  if (!echo) {
    const ctx = new OfflineAudioContext(1, Math.max(1, samples.length), sampleRate);
    const buf = ctx.createBuffer(1, Math.max(1, samples.length), sampleRate);
    buf.copyToChannel(samples, 0);
    return buf;
  }
  const tail = Math.floor(sampleRate * 2.5);
  const ctx = new OfflineAudioContext(2, samples.length + tail, sampleRate);
  const buf = ctx.createBuffer(1, samples.length, sampleRate);
  buf.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse(ctx);
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  dry.gain.value = 1 - echo * 0.4;
  wet.gain.value = echo * 0.7;
  src.connect(dry).connect(ctx.destination);
  src.connect(convolver).connect(wet).connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

/** Plays an AudioBuffer. Returns a function that stops it. */
export function playBuffer(buffer, onEnded) {
  const ctx = audioContext();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.onended = () => onEnded?.();
  src.start();
  return () => { try { src.stop(); } catch { /* already ended */ } };
}

/** A WAV file of an AudioBuffer (its channels mixed to mono). */
export function bufferToWav(buffer) {
  const n = buffer.length;
  const mono = new Float32Array(n);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) mono[i] += d[i] / buffer.numberOfChannels;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mono[i]));
  if (peak > 0.98) for (let i = 0; i < n; i++) mono[i] *= 0.98 / peak; // no clipping after the reverb
  return encodeWav(mono, buffer.sampleRate);
}

/** 16-bit PCM WAV of mono samples, for the AI voice service. */
export function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
