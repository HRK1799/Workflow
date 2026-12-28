# Read Quran (web)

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

A landing page (**Home**) for first-time visitors, a top bar with the profile button, and five tabs: **Home**,
**Today**, **Recite**, **Masjids** and **Qibla**.

- **Accounts (optional):** sign up and sign in with a passkey (Face ID / Touch ID, no password), through
  `QuranRecite-push/` (WebAuthn checked on the server; one Durable Object per account). The profile holds a name,
  photo, goals (daily takes, what you are memorising, reciter) and, if you choose, your prayer location (rounded to
  about 100 m). Bookmarks, progress, revision plan and settings sync between phones; recordings never leave the
  phone. Delete the account in Profile (`src/account.js`, `src/sync.js`, `src/profileview.js`).

- **Prayer times (Today):** the five prayers with when each starts and ends, the next prayer with a countdown,
  sunrise and the Islamic midnight; methods MWL, ISNA, Egypt, Umm al-Qura and Karachi, Asr Shafi'i or Hanafi,
  angle-based high-latitude rule (`src/prayer.js`). Computed on the phone: the location never leaves it. Tested
  against AlAdhan for 5 cities in winter and at the June solstice (`test/prayer.test.js`).
- **Daily Ayah (Today):** one ayah a day, the same for everyone, cycling through all 6,236 (`src/daily.js`), with
  Listen, Practise it and Bookmark.
- **Review today (Today):** a revision (muraja'a) plan: each ayah recited with a check gets a next date, doubling
  after a clear take (1, 2, 4 … 60 days), tomorrow after differences (`src/review.js`).
- **My Masjid:** each verified masjid has its own page (`masjid.html?m=<id>`, no account needed) with the jamaat times the
  masjid itself sets, when they were last confirmed, planned changes and facilities, in English, Hindi and Urdu. People
  follow it to be told when the times change. Committees register and look after their masjid, invite the muezzin and
  print a QR poster on the masjid desk (`masjid-desk.html`), where the admin also checks and verifies masjids. The words
  are in `src/masjidtext.js`, the time rules in `src/masjidtimes.js`.
- **Masjid accounts:** on the desk the team enters money in and out, another lead approves, months are closed and a picture
  is made for WhatsApp (`src/masjidbook.js`); the public page shows totals by type only (`src/masjidmoney.js`).
- **Masjids:** masjids near you from OpenStreetMap (© OpenStreetMap contributors, ODbL) via an Overpass server,
  with a fallback server and a one-day cache; only an area rounded to about 10 km is sent, and distances are
  computed on the phone (`src/masjids.js`). **Add a missing masjid**: a short form (name, type, Jumu'ah, details,
  geotag), a duplicate check within 150 m, then a public OpenStreetMap note that local mappers verify; your
  submissions and their status are kept on the phone.
- **Reminders (Today):** salat (at each start, and 30 minutes before each end) and water (every 1–3 hours in a
  window), each at three levels: **Easy**, snooze or turn off until the next salat; **Medium**, recite the ayah
  shown (salat) or take a photo while drinking (water) first, the photo never leaving the phone; **Hard**, custom,
  coming later. Shown in the app when due, and as notifications through `QuranRecite-push/` when it is set up
  (`src/reminders.js`, `src/reminderview.js`, `src/push.js`, `public/sw.js`).
- **Daily Ayah wallpaper (Today):** save today's ayah as a phone-sized wallpaper; a new one is published every night
  at `/Workflow/wallpaper/today.png` for an iPhone Shortcuts automation (`src/wallpaper.js`, `wallpaper.html`,
  `tools/render-wallpaper.mjs`).
- **Qibla:** bearing and distance from the saved location, and a live compass where the phone has one
  (`src/qibla.js`, `src/qiblaview.js`).

- **Choose the ayah:** surah and ayah pickers with ‹ Previous / Next ›, the ayah's Uthmani text and the Saheeh
  International translation from api.alquran.cloud (`src/ayahtext.js`), ★ bookmarks (`src/bookmarks.js`).
- **Listen from here:** plays each ayah by the chosen reciter, repeated 1–10× for memorising, to the end of the surah,
  following along in the text.
- **Progress:** a daily streak, takes today and ayat recited with no differences found (`src/progress.js`, on the
  device).

- **Recite:** the app captures the microphone itself, feeds the model (`model.session()` + `push`) and shows what it
  heard as Arabic letters, with the raw tokens below. It judges nothing.
- **Recordings:** every Recite take, and plain recordings from **● Record**, are kept on the phone (IndexedDB)
  until deleted (`src/recordings.js`).
- **Voice changer:** pitch (±12 semitones), speed (0.5–1.5×) and echo sliders plus presets; play the result or
  save it as a WAV (`src/studio.js`, `src/effects.js`, all on the device).
- **Correction log:** choose the ayah, recite it, and the log lists where the model heard something other than what
  the ayah has, with **▶ Hear the correct recitation**. It comes only from Quran Lab's documented feedback engine
  (`src/feedback/engine.js`, https://sdk.quranlab.ai/docs/engine) with the model's own calibration, strict set,
  validated checks (letters, vowels, madd, per-word readout); qalqalah only when chosen (experimental); shadda
  never (off in this calibration). Under madd and qalqalah notes: where the books state the rule. The engine passes Quran Lab's engine vectors in `test/engine.test.js`; in a dev
  build, `/?engine-check` runs the live check on every sample clip in every context.
- **Listen to a reciter:** the same ayah by published reciters, from everyayah.com (`src/quran.js`).
- **AI voice (optional):** re-voices your take in a generic synthetic voice through `QuranRecite-voice/` (a
  Cloudflare Worker). Off until the repository variable `VOICE_URL` is set; it asks before sending anything.

`npm test` runs the tests (Arabic letters, effects).

## Deploy

A production web key works only from the site's exact `https://` origin. Once the site has an address, ask your
assistant to add it to the key and get the production key, then set it as `VITE_QURANLAB_KEY` in
`.env.production.local` or the host's build environment (never commit it), and `npm run build`. If the site sends a
Content-Security-Policy, add the lines from the SDK's README.

## Tajweed table

`public/tajweed-table.json` (madd entries, shadda and qalqalah letters, rule citations; about 250 KB compressed) is
built once from Quran Lab's dataset and loaded when the first take is checked:

```sh
# the dataset at a pinned revision (quran_phonetics.jsonl, rulings.jsonl, rule_citations.jsonl) into a folder, then:
python3 tools/build_tajweed_table.py --dataset <folder> --dataset-revision <revision> --g2p-commit <quran-g2p commit> \
  --out public/tajweed-table.json
```

`test/tajweed-table.test.js` checks it against Quran Lab's engine vectors.
