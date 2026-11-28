# Quran Recite voice proxy (option C: generic AI voice)

A Cloudflare Worker that re-voices a learner's take in a **generic synthetic voice** with ElevenLabs
speech-to-speech. It keeps the API key secret, answers only the origins in `ALLOWED_ORIGINS` and stores nothing.
It is never used to imitate a real reciter: pick one of ElevenLabs' stock default voices.

The take leaves the learner's phone only when they tap **AI voice** and agree in the app.

## Set up (once)

1. Accounts: [ElevenLabs](https://elevenlabs.io) (create an API key; speech-to-speech uses credits, see their
   plans) and [Cloudflare](https://dash.cloudflare.com) (Workers free plan is enough).
2. In ElevenLabs, open the default voices, choose a generic voice and copy its voice id into `VOICE_ID` in
   `wrangler.toml`.
3. On a computer with Node:
   ```sh
   cd QuranRecite-voice
   npx wrangler login
   npx wrangler secret put ELEVENLABS_API_KEY
   npx wrangler deploy
   ```
   It prints the worker's address, e.g. `https://quran-recite-voice.<you>.workers.dev`.
4. In GitHub: Settings → Secrets and variables → Actions → **Variables** → New repository variable
   `VOICE_URL` = that address. Run the Pages deploy again: the app then shows **▶ AI voice**.

Anyone on your site can use the proxy, and each use spends your ElevenLabs credits: watch your usage there.
