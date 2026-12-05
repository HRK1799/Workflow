# Quran Recite (Android)

The Android app is a **Trusted Web Activity**: it opens the live web app, https://hrk1799.github.io/Workflow/,
full screen in Chrome. There is one app to maintain. Every change merged to `QuranRecite-web` is on Android
as soon as the site deploys. Reminders (web push, shown as the app's own notifications), the microphone,
location and the Quran Lab model all work as on the web, with the same key.

Rebuild and upload a new version only when this folder changes, for example the name, icon, colours or
Android settings.

## Build

GitHub Actions (`.github/workflows/android.yml`) builds on every push that changes this folder, or by hand
from Actions › Build Quran Recite Android › Run workflow. The run's artifact holds:

- `app-release.aab`: upload this to Google Play.
- `app-release.apk`: install it on a phone to test.

The build is signed with the **upload key**, kept only in these repository secrets:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the upload `.jks` file, base64 |
| `ANDROID_KEYSTORE_PASSWORD` | its password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | the key password (the same as the keystore's) |

Keep a copy of the `.jks` file and its password somewhere safe outside GitHub. Never commit it: `.gitignore`
excludes `*.jks`.

Upload key SHA-256: `4C:70:5E:FC:EF:E5:67:00:AC:12:FB:7A:BE:2A:A3:82:B3:96:D5:0E:53:54:3D:9E:54:C2:0B:4F:54:32:6D:C2`

## Digital Asset Links (no address bar)

Chrome shows the app without a browser bar only when the site names the app back. That happens through
`https://hrk1799.github.io/.well-known/assetlinks.json`, served from the `hrk1799.github.io` repository
because a project site cannot serve the domain root.

`assetlinks.json` in this folder is the file to publish there. After the first upload to Google Play, open
Play Console › Test and release › App integrity › App signing and copy the **App signing key certificate**
SHA-256. Add it to `sha256_cert_fingerprints`, next to the upload key's, then publish the file again.

## Google Play

1. Create the app in Play Console. The package name is `io.github.hrk1799.quranrecite`.
2. Upload `app-release.aab` and accept Play App Signing.
3. Add Play's app signing SHA-256 to `assetlinks.json`, as described above.
4. Store listing: reuse the web app's name, description and icon (`QuranRecite-web/public/icon-512.png`).
