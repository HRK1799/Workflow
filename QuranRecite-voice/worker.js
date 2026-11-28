// Quran Recite voice proxy (Cloudflare Worker). The web app posts a learner's take (16 kHz WAV, at most ~60 s) only
// when the learner taps "AI voice" and agrees; this worker sends it to ElevenLabs speech-to-speech with a stock,
// generic synthetic voice (VOICE_ID) and returns the audio. The API key stays here as a secret, never in the page.
// It stores nothing. Configure in wrangler.toml (VOICE_ID, ALLOWED_ORIGINS) and `wrangler secret put ELEVENLABS_API_KEY`.

const MAX_BYTES = 2_100_000; // 60 s of 16 kHz 16-bit mono WAV, plus the header

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response('origin not allowed', { status: 403 });
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      vary: 'origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return new Response('POST a WAV take', { status: 405, headers: cors });
    if (!env.ELEVENLABS_API_KEY || !env.VOICE_ID) return new Response('voice proxy not configured', { status: 500, headers: cors });

    const audio = await request.arrayBuffer();
    if (audio.byteLength === 0 || audio.byteLength > MAX_BYTES) {
      return new Response('the take must be between 0 and 60 seconds', { status: 413, headers: cors });
    }
    const form = new FormData();
    form.append('audio', new Blob([audio], { type: 'audio/wav' }), 'take.wav');
    form.append('model_id', env.MODEL_ID || 'eleven_multilingual_sts_v2');
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/speech-to-speech/${encodeURIComponent(env.VOICE_ID)}?output_format=mp3_44100_128`,
      { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, body: form },
    );
    if (!upstream.ok) {
      return new Response(`voice service error ${upstream.status}: ${(await upstream.text()).slice(0, 300)}`, { status: 502, headers: cors });
    }
    return new Response(upstream.body, { headers: { ...cors, 'content-type': upstream.headers.get('content-type') || 'audio/mpeg' } });
  },
};
