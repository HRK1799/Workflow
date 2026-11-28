# Quran Recite (web)

A minimal Vite page on Quran Lab's TajweedFormer SDK (`@quran-lab/tajweedformer` 4.0.2). The SDK runs the model in
the learner's browser and reports what it heard; this page shows that output and judges nothing.

## Run

```sh
cp .env.example .env.development.local   # put your Quran Lab development web key (http://localhost:*) in it
npm install
npm run dev                              # open the address Vite prints, tap Recite, allow the microphone
```

`http://localhost:5173/?quranlab-sample` (development only) plays the model's first sample clip with no microphone
and prints what it heard and `client.diagnose()` to the console.

## What it does

- **Recite:** the app captures the microphone itself, feeds the model (`model.session()` + `push`) and shows what it
  heard as Arabic letters, with the raw tokens below. It judges nothing.
- **Your take:** the last take stays in memory on the phone; play it back normally, deeper, higher, slower, faster
  or with a masjid echo (`src/effects.js`, all on the device).
- **Listen to a reciter:** the same ayah by published reciters, from everyayah.com (`src/quran.js`).
- **AI voice (optional):** re-voices your take in a generic synthetic voice through `QuranRecite-voice/` (a
  Cloudflare Worker). Off until the repository variable `VOICE_URL` is set; it asks before sending anything.

`npm test` runs the tests (Arabic letters, effects).

## Deploy

A production web key works only from the site's exact `https://` origin. Once the site has an address, ask your
assistant to add it to the key and get the production key, then set it as `VITE_QURANLAB_KEY` in
`.env.production.local` or the host's build environment (never commit it), and `npm run build`. If the site sends a
Content-Security-Policy, add the lines from the SDK's README.
