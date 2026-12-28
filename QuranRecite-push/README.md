# Read Quran server: reminder notifications and accounts

A Cloudflare Worker that sends the app's salat and water reminders as Web Push notifications when the app is
closed. Each phone's app sends its next reminders (time, title, text) and its push subscription; a Durable Object
per phone wakes at each reminder and sends it, encrypted for that phone (RFC 8291, VAPID RFC 8292). It never
receives a location. The VAPID key pair is made on first use and kept by the Worker.

It also holds the optional **accounts**: sign-up with an email and password (the address is verified with a
6-digit code sent by email; password reset the same way), and passkeys (WebAuthn, checked here: challenge, origin,
RP ID, user presence, signature, signature counter; attestation "none"), signed 30-day sessions, the profile
(`/me`: name, photo, place, phone, blood group, date of birth, emergency contact, the emergency card's choices)
and synced data (`/sync`), and account deletion. Passwords are kept only as a PBKDF2-SHA-256 hash (100,000
iterations, a random salt each) and codes only as a hash, for 15 minutes and 5 tries; 10 wrong passwords lock
sign-in for 15 minutes. One Durable Object per account, per passkey and per email address.

## Set up once (from a phone is fine)

1. Create a free account at https://dash.cloudflare.com and open **Workers & Pages** once (this sets up your
   `workers.dev` address).
2. **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"** template → Create. Copy the token.
3. Note your **Account ID** (Workers & Pages overview, right side).
4. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**:
   `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the ID).
5. Run the **Deploy Read Quran web to Pages** workflow (Actions tab → Run workflow), or merge any change.
   It deploys this server, then builds the app with its address.

On iPhone, notifications work for the app opened from the Home Screen (Safari → Share → Add to Home Screen),
iOS 16.4 or later: then **Today → Reminders → Turn on notifications**.

`npm test` checks the encryption (a simulated browser decrypts it) and the VAPID signature.

## Email accounts (Resend)

Sign-up codes and password resets are sent with [Resend](https://resend.com). Until it is set up, the app's
"Create account" with email answers "email is not set up on the server yet"; passkeys work without it.

1. You need a domain you own (e.g. from Cloudflare Registrar or Namecheap, about $10 a year).
2. Create a free Resend account (3,000 emails a month), **Domains → Add domain**, and add the DNS records it shows
   (an MX, a TXT for SPF and a TXT for DKIM) at your domain's DNS. Wait until Resend shows it **Verified**.
3. **API Keys → Create API key**, permission "Sending access", for that domain. Copy it (it is shown once).
4. In GitHub, **Settings → Secrets and variables → Actions**:
   - Secret `RESEND_API_KEY`: the key.
   - Variable `EMAIL_FROM`: the sender, e.g. `Read Quran <no-reply@your-domain.com>` (an address on the
     verified domain).
5. Run the Pages workflow: it gives both to this server.

To try it before a domain is verified, `EMAIL_FROM` can be `Read Quran <onboarding@resend.dev>`: Resend then
sends only to the email of your own Resend account.

`node test/email-e2e.mjs` checks the whole flow against `wrangler dev` with a stand-in for Resend (see the file).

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
   `https://readquranmajid.com/?support=premium` for Premium, `…/?support=thanks` for donations.
3. **Settings → Webhooks → +**: URL `https://quran-recite-push.<your-subdomain>.workers.dev/billing/webhook`,
   a signing secret of your choice, events `subscription_created`, `subscription_updated`, `subscription_cancelled`,
   `subscription_resumed`, `subscription_expired`, `subscription_paused`, `subscription_unpaused`.
4. In GitHub, **Settings → Secrets and variables → Actions**:
   - Secret `LEMONSQUEEZY_WEBHOOK_SECRET`: the signing secret.
   - Variables `LS_PREMIUM_MONTHLY_URL`, `LS_PREMIUM_YEARLY_URL`, `LS_DONATE_URL`, `LS_DONATE_MONTHLY_URL`: each
     variant's checkout link (Share → checkout URL), and `LEMONSQUEEZY_STORE_ID` (your store's number).
5. Run the Pages workflow. Test with Lemon Squeezy's test mode first: test purchases show "(test purchase)" in the app.

## Donations by UPI (India)

The Donate card can also take UPI: a "Pay with a UPI app" button (Google Pay, PhonePe, Paytm, BHIM, bank apps)
and a UPI QR code, with amounts of ₹51, ₹101, ₹251, ₹501 or any amount. The money goes straight to the bank account
behind the UPI ID, with no fees; nothing passes through this server, and the app cannot confirm a payment.

1. Use a UPI ID on an Indian bank account. For regular donations a free business UPI ID (PhonePe Business, Paytm
   for Business, Google Pay for Business) is safer than a personal one.
2. In GitHub, **Settings → Secrets and variables → Actions → Variables**: `UPI_ID` (e.g. `name@okhdfcbank`) and
   `UPI_NAME` (the name donors see, e.g. `Read Quran`).
3. Run the Pages workflow.

UPI is not shown inside the Google Play app: Google Play asks apps that are not registered charities to take
donations through Play's own billing.

## Ask a Mufti

Users ask questions (written, a voice note, photos or PDFs) and verified muftis answer them (written, a voice note,
files). Questions are private to the asker, the muftis and the admin; an asker may share an answered question
anonymously (the words only). The admin adds each mufti with the checks done (identity, certificate, a reference) and
gives them a first password, which they must change when they first sign in on the Mufti desk (`mufti.html`).
Everything about questions is in one Durable Object (`Desk`, SQLite); voice notes and files are in Cloudflare R2.

1. **Choose the admin.** Sign in to the app once (passkey or email), open
   `https://readquranmajid.com/mufti.html` and copy *Your account ID*. In GitHub, **Settings → Secrets and
   variables → Actions → New repository secret**: `ADMIN_IDS` = that ID (several IDs: comma-separated).
   (`ADMIN_EMAILS` works too, for an account whose email is verified.)
2. **Turn on R2 for voice notes and files** (questions work as text without it): in the Cloudflare dashboard,
   **R2 Object Storage → Purchase R2 / Get started** (the free plan is 10 GB a month; Cloudflare asks for a card).
   Check that the API token in `CLOUDFLARE_API_TOKEN` has **Account → Workers R2 Storage → Edit** (the "Edit Cloudflare
   Workers" template includes it). Then add the GitHub **variable** `R2_ENABLED` = `true`.
3. Run the Pages workflow. It creates the bucket `quran-recite-files`, binds it, and deploys.
4. On the Mufti desk, the admin adds muftis (**Muftis → Add a mufti**) and gives each the first password shown, privately.

Limits: 5 questions a day per user, 5,000 characters a message, 5 files of up to 10 MB each (photos, PDFs, voice notes).
Askers are told by email when an answer comes (only when email is set up; the email holds no words of the question).
Deleting an account deletes its questions and files.

`node test/qa-e2e.mjs` checks the whole flow against `wrangler dev` with an R2 binding and `ADMIN_EMAILS`.

## Masjids

Committees register their masjid; nothing is public until the admin verifies it (`src/masjid.js`). Only **super admins** of
the Mufti desk can do this, since applications hold phone numbers; each decision is in the history log. On `masjid-desk.html`, under **Admin**:

1. Call both committee members, look at the notice board photo (or visit), and ask two people who know the masjid. All
   three are needed before **Verify this masjid** works.
2. Once verified, its page opens and its leads can print the QR poster. After a year it is marked to be verified again.
3. **Pause this page** hides a masjid at once, with a reason that its committee sees.

Leads invite the muezzin with a link that works once, for 7 days. Proof photos need R2 (`R2_ENABLED`, see Ask a Mufti);
without it, registering still works and the admin asks for the photo by phone. Followers' notification addresses are not in
the nightly backup: phones send them again when the app or a masjid page is opened. `test/masjid-e2e.mjs` checks the whole
journey against `wrangler dev`.

### A masjid's accounts

`src/book.js` keeps each masjid's accounts in that masjid's own object and enforces the rules: one person enters and a
different lead approves; only approved entries count; nothing is edited or deleted, a correction cancels an entry and both
stay; collections in cash name two counters; an expense over the masjid's limit needs a photo of the bill; zakat is its own
fund and cannot be overspent; a month closes only when cash and bank match, and is then locked. The public route gives
totals by type only. The admin can look but not enter or approve. The accounts are in the nightly backup and come back only
where they are gone altogether; bill photos are in R2, not in the backup.

## Users and backups (the admin, on the Mufti desk)

- **Users**: every account, with counts (users, active this week, disabled), search by name, email or ID, **Export
  data** (everything the server keeps about one person, as JSON, for their request; never the password hash) and
  **Disable** (they are signed out at once and cannot sign in until enabled again). An account is listed once it
  signs in or opens the app.
- **Backups**: every night at 20:47 UTC (02:17 India time; the cron in `wrangler.toml`) all accounts with their
  synced data and every table of the desk are saved to R2 as `backups/YYYY-MM-DD.json.gz`; 30 days are kept. The
  desk shows the last outcome, makes one now, downloads one, and **restores what is missing** from one (a deleted
  account, a lost question) without changing anything that is there now. Needs R2 (`R2_ENABLED`). Voice notes and
  files are already in R2 and are not copied.

No separate database server is needed: accounts are Durable Objects, questions are the desk's SQLite.

`node test/backup-e2e.mjs` checks the list, export, disabling, the nightly job, download and restore against
`wrangler dev --test-scheduled` with an R2 binding.


## The team and the history log

- **Super admins** (at most two): the accounts in `ADMIN_IDS` / `ADMIN_EMAILS` (fixed; they cannot be removed on the
  desk), plus one added on the desk (Mufti desk › Team). They can do everything, add and remove admins, and read the
  history log.
- **Admins**: added by a super admin by the email of their Read Quran account, with the areas they may use: Muftis,
  Questions, Users, Backups.
- **History log** (Mufti desk › History, super admins only): what admins and muftis do, and each account's sign-ins,
  wrong passwords and password or email changes, never what anyone reads or recites. Kept for one year (the nightly
  job removes older entries); a deleted account's sign-ins go with it, and other entries keep only its id.
