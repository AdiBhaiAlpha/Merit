# Deshbook, Device-aware App Download Blueprint

Settings → "অ্যাপ ডাউনলোড করুন" এবং Feed popup-এর Download বাটন দুটোই
`/get-app` পেজে যায়। ওই পেজ visitor-এর ডিভাইস শনাক্ত করে সঠিক প্যাকেজ দেয়
(`app/get-app/page.jsx` → `detectPlatform()`):

| Device | Download flow | Artifact location |
|---|---|---|
| Android phone/tablet | Direct APK download | GitHub Release asset (`Merit-Android.apk`) |
| iPhone / iPad | PWA, Safari → Share → Add to Home Screen | Merit website |
| Windows / Linux / macOS | Browser PWA install | Merit website |

The APK is a GitHub Release binary, not a repository `raw.githubusercontent.com` file.
Vercel serves the website only; `/download/merit-android.apk` redirects to the public
release asset. Local APK files under `public/downloads/` are ignored by Git and Vercel.

## APK build and release

### Primary path: GitHub Actions

`.github/workflows/android-release.yml` builds everything and publishes
`Merit-Android.apk` to a GitHub Release — no local Android SDK needed:

1. Bump `versionCode` / `versionName` in `android/app/build.gradle` (and
   `APK_VERSION` below), e.g. `1.1.7` / code `17`.
2. Update the release URLs/versions in `app/get-app/page.jsx`,
   `app/get-app/layout.jsx`, and the `/download/merit-android.apk` redirect
   in `next.config.mjs` to the new tag (e.g. `v1.1.7`). Set `APK_SIZE` /
   `fileSize` to the built APK's size after the first build.
3. Merge to `main`, then run **Actions → Android Release APK → Run workflow**
   with the version (e.g. `v1.1.7`), or push a `v*.*.*` tag.
4. The workflow exports the website (`scripts/export-static.mjs`), copies it
   into `android/app/src/main/assets/public/`, builds the APK, and attaches
   it to the GitHub Release named `Merit Android vX.Y.Z`.
5. Deploy the website (Vercel) so `/download/merit-android.apk` and
   `/get-app` point at the new release asset.

### Signing (GitHub Actions secrets)

Release builds are signed only if these repository secrets exist:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64 of the release `.jks` keystore file |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias (e.g. `merit-release`) |
| `ANDROID_KEY_PASSWORD` | Key password |

The local workspace copy is `android/merit-release.jks` +
`android/keystore.properties` (both gitignored — never commit them).
Back them up somewhere safe: **whoever holds this keystore controls all
future Merit updates.** Without the secrets, CI falls back to a
debug-signed APK (installs fresh, but cannot update previous releases in
place) and the workflow/release notes warn about it.

### Manual fallback (local build)

1. Export the website with `node scripts/export-static.mjs` → `out/`.
2. Copy `out/` to `android/app/src/main/assets/public/`; the export script strips APKs
   so the Android package never contains a copy of itself or an older APK.
3. Build with `cd android && ./gradlew :app:assembleRelease`, using the permanent,
   ignored release signing properties and keystore. Never commit either signing secret.
4. Upload the signed artifact as `Merit-Android.apk` to the GitHub Release for the
   new version tag in `AdiBhaiAlpha/Merit`.

Keep Vercel deployment artifacts below Vercel's per-file limit; do not put APK binaries
in the Vercel deployment. R2 video credentials must be provided via server-only
environment variables (see `.env.example`), never committed in source.

## APK-এর ভেতরে যা আছে

- পুরো Deshbook web app (HTML/CSS/JS) `assets/public/`-এ, remote URL নয়,
  অফলাইনেও খোলে; data live-sync হয় Firebase RTDB থেকে।
- Native: `SyncService` (foreground service, ~18s polling) RTDB থেকে reactions,
  comments, replies, shares, mentions, নতুন পোস্ট ও inbox message দেখে
  Facebook Lite/Messenger-স্টাইলের native notification দেয়।
- Permissions: `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE(_DATA_SYNC)`,
  `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`,
  INTERNET, camera/media (upload-এর জন্য)।
- FCM push: `android/firebase-push/DeshbookMessagingService.java` প্রস্তুত আছে ,
  Firebase Console থেকে `google-services.json` যোগ করলেই instant push চালু হয়
  (ততক্ষণ SyncService polling দিয়ে একই notification দেয়)।

## Desktop/iOS প্যাকেজের অবস্থা

iOS-এ sideload IPA Apple-এর signing ছাড়া সম্ভব নয়, তাই PWA পথটাই সঠিক।
Windows `.exe` / Linux `.deb` / macOS `.dmg` বানাতে Tauri/Electron build লাগে ,
`/get-app`-এর routing কাঠামো প্রস্তুত; ফাইলগুলো `public/downloads/`-এ রাখলেই
ওই পেজের platform branch থেকে সরাসরি serve করা যাবে।
