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

## Premium and donations (Lemon Squeezy)

Premium is a supporter subscription (badge, themes, app icons; nothing else is locked). The app opens Lemon
Squeezy's checkout with the account's id (`checkout[custom][user_id]`); Lemon Squeezy then calls
`POST /billing/webhook`, which checks the `X-Signature` (HMAC-SHA-256 of the body with the webhook's signing secret)
and keeps on the account only the status, plan name, renewal/end dates and the "manage subscription" link. Card
details and email addresses stay with Lemon Squeezy. Donations need nothing here.

1. In Lemon Squeezy, create a store, then products:
   - **Premium**: a subscription with two variants, *Monthly* $2.99 and *Yearly* $24.99.
   - **Donation**: a one-time product with "pay what you want", and a **Monthly donation** subscription
     (pay what you want, or a few fixed amounts).
2. For each product, set the confirmation button link to return to the app:
   `https://hrk1799.github.io/Workflow/?support=premium` for Premium, `…/?support=thanks` for donations.
3. **Settings → Webhooks → +**: URL `https://quran-recite-push.<your-subdomain>.workers.dev/billing/webhook`,
   a signing secret of your choice, events `subscription_created`, `subscription_updated`, `subscription_cancelled`,
   `subscription_resumed`, `subscription_expired`, `subscription_paused`, `subscription_unpaused`.
4. In GitHub, **Settings → Secrets and variables → Actions**:
   - Secret `LEMONSQUEEZY_WEBHOOK_SECRET`: the signing secret.
   - Variables `LS_PREMIUM_MONTHLY_URL`, `LS_PREMIUM_YEARLY_URL`, `LS_DONATE_URL`, `LS_DONATE_MONTHLY_URL`: each
     variant's checkout link (Share → checkout URL), and `LEMONSQUEEZY_STORE_ID` (your store's number).
5. Run the Pages workflow. Test with Lemon Squeezy's test mode first: test purchases show "(test purchase)" in the app.
