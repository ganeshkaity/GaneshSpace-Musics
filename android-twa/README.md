# GaneshSpace Music — Android TWA (Trusted Web Activity)

This folder turns the deployed **GaneshSpace Music** Next.js PWA into an installable Android app (`.apk` / `.aab`) using Google's **Trusted Web Activity (`@bubblewrap/cli`)** — keeping **100% of existing UI and features unchanged**.

## What Was Already Configured in the Web App
1. **Digital Asset Links:** [public/.well-known/assetlinks.json](../public/.well-known/assetlinks.json) + `Content-Type: application/json` header in [next.config.mjs](../next.config.mjs).
2. **Manifest App Linking:** `related_applications` in [public/manifest.json](../public/manifest.json) (pairs with `getInstalledRelatedApps()` and `android-app://` detection in [PwaInstallContext.js](../app/context/PwaInstallContext.js)).
3. **TWA OAuth Compatibility:** `signInWithRedirect` + `getRedirectResult` fallback in [AuthContext.js](../app/context/AuthContext.js) when running inside `android-app://` TWA.
4. **Screen-Off Background Audio Hardening:** [MusicPlayerContext.js](../app/context/MusicPlayerContext.js) pre-enriches the next 3 tracks into `queueRef.current`, preloads audio buffers, keeps `navigator.mediaSession.playbackState = 'playing'` across brief buffering gaps, handles `seekbackward` / `seekforward`, and re-syncs progress on screen unlock.

---

## One-Command TWA Build (Once Deployed to HTTPS)

Run from the repository root with your live HTTPS domain:

```powershell
npm run twa:setup -- --domain https://your-deployed-domain.com --build
```

What this script does automatically:
1. Creates a release signing keystore at `android-twa/android.keystore` (via `keytool`) and extracts its `SHA-256` fingerprint.
2. Writes your real `SHA-256` fingerprint into `public/.well-known/assetlinks.json` (**commit & redeploy** so `https://your-deployed-domain.com/.well-known/assetlinks.json` serves it before opening the APK!).
3. Runs `@bubblewrap/cli` to generate the Android Gradle project in `android-twa/` with:
   - `enableNotifications: true` (Chrome TWA Notification Delegation for FCM push notifications)
   - Permissions: `INTERNET`, `POST_NOTIFICATIONS`, `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`
4. Compiles `app-release-signed.apk` and `app-release-bundle.aab`.

> **Note if publishing to Google Play:** Google Play App Signing re-signs your `.aab` with a Play App Signing key. Copy the **App signing key certificate SHA-256** from Play Console -> *Setup -> App signing* and add it to the `sha256_cert_fingerprints` array in `public/.well-known/assetlinks.json`.

---

## Testing Screen-Off Playback on Android
1. Deploy your Next.js app so `https://your-deployed-domain.com/.well-known/assetlinks.json` returns HTTP `200`.
2. Install `android-twa/app-release-signed.apk` on your Android phone (`adb install android-twa/app-release-signed.apk`).
3. Launch **GS Music** — confirm there is **no Chrome URL bar** (Asset Links verified).
4. Start playing a song, press the **Power button (screen lock)**, and let tracks auto-advance across multiple songs.
5. On strict OEM devices (Xiaomi MIUI/HyperOS, Vivo, Oppo, Realme, Samsung), if Chrome itself gets battery-killed after 10+ minutes locked, open Android **Settings -> Apps -> Chrome (and GS Music) -> Battery -> Unrestricted**.
