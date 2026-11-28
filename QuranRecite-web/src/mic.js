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
