# Quran Recite server: reminder notifications and accounts

A Cloudflare Worker that sends the app's salat and water reminders as Web Push notifications when the app is
closed. Each phone's app sends its next reminders (time, title, text) and its push subscription; a Durable Object
per phone wakes at each reminder and sends it, encrypted for that phone (RFC 8291, VAPID RFC 8292). It never
receives a location. The VAPID key pair is made on first use and kept by the Worker.

It also holds the optional **accounts**: passkey sign-up and sign-in (WebAuthn, checked here: challenge, origin,
RP ID, user presence, signature, signature counter; attestation "none"), signed 30-day sessions, the profile
(`/me`) and synced data (`/sync`), and account deletion. One Durable Object per account and per passkey; no
passwords are ever stored.

## Set up once (from a phone is fine)

1. Create a free account at https://dash.cloudflare.com and open **Workers & Pages** once (this sets up your
   `workers.dev` address).
2. **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"** template → Create. Copy the token.
3. Note your **Account ID** (Workers & Pages overview, right side).
4. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**:
   `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the ID).
5. Run the **Deploy Quran Recite web to Pages** workflow (Actions tab → Run workflow), or merge any change.
   It deploys this server, then builds the app with its address.

On iPhone, notifications work for the app opened from the Home Screen (Safari → Share → Add to Home Screen),
iOS 16.4 or later: then **Today → Reminders → Turn on notifications**.

`npm test` checks the encryption (a simulated browser decrypts it) and the VAPID signature.
