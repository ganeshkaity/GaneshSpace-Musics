<div align="center">
  <img src="public/icons/musics_logo.png" alt="GaneshSpace Music Logo" width="96" height="96" />

  <h1>GaneshSpace Music</h1>

  <p>
    Cross-platform music streaming application built with Next.js 14 and Firebase.<br />
    Delivered as a responsive web app, installable PWA, Android Trusted Web Activity (TWA),<br />
    Capacitor Android APK releases, and an Electron Windows desktop app from one codebase.
  </p>

  <p>
    <a href="https://ganeshspacemusics.vercel.app">
      <img src="https://img.shields.io/badge/Live_Web_App-ganeshspacemusics.vercel.app-1ED760?style=flat-square&logo=vercel&logoColor=white" alt="Live Web App" />
    </a>
    <a href="https://github.com/ganeshkaity/GaneshSpace-Musics/releases/latest">
      <img src="https://img.shields.io/badge/Android_APK-Latest_Release-181717?style=flat-square&logo=android&logoColor=3DDC84" alt="Android APK Release" />
    </a>
    <img src="https://img.shields.io/badge/Next.js-14.1-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 14" />
    <img src="https://img.shields.io/badge/React-18.2-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18" />
    <img src="https://img.shields.io/badge/Firebase-10.8-1F1F1F?style=flat-square&logo=firebase&logoColor=FFCA28" alt="Firebase" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Electron-42-191C24?style=flat-square&logo=electron&logoColor=9FEAF9" alt="Electron" />
  </p>

  <p>
    <a href="#screenshots">Screenshots</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="#tech-stack">Tech Stack</a> ·
    <a href="#platform-delivery">Web / PWA / TWA / Capacitor / Desktop</a> ·
    <a href="#api-reference">API Reference</a> ·
    <a href="#getting-started">Getting Started</a>
  </p>
</div>

---

## Overview

**GaneshSpace Music** (`com.ganeshspace.musics`) is a full-stack audio streaming platform engineered primarily for Indian and global multilingual catalogs across **18 languages** (Hindi, English, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Punjabi, Gujarati, Odia, Spanish, Korean, Japanese, French, Arabic, Portuguese, and German).

The repository centers on a **Next.js 14 App Router** backend and client running on Vercel, backed by **Firebase Authentication** and **Cloud Firestore** via both the Web SDK and a zero-dependency signed Service Account REST layer. It pairs **JioSaavn** catalog resolution (with a pure-JS FIPS 46-3 DES-ECB cipher fallback for OpenSSL 3 environments) with **Apple iTunes** `1000x1000` artwork enrichment and 30-second previews, **LRCLIB** timestamped `.lrc` lyrics, **YouTube** privacy-enhanced embeds, **Firebase Cloud Messaging (FCM)** push notifications with optional **OpenRouter** curation, and a built-in **Admin Console**.

---

## Screenshots

### Desktop Web & Electron

<table>
  <tr>
    <td width="50%" align="center">
      <img src="public/screenshots/widescreen-1.png" alt="Desktop Home Hero Carousel" /><br />
      <sub><strong>Home Hero &amp; Discovery</strong> — Curated radio carousel, voice search, and 18-language switcher.</sub>
    </td>
    <td width="50%" align="center">
      <img src="public/screenshots/widescreen-4.png" alt="Desktop Home Feed" /><br />
      <sub><strong>Continue Listening &amp; Trending</strong> — Session restoration and trending charts.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="public/screenshots/widescreen-2.png" alt="Desktop Full-Screen Player" /><br />
      <sub><strong>Full-Screen Player</strong> — Seekbar, queue controls, sleep timer, lyrics preview, and share cards.</sub>
    </td>
    <td width="50%" align="center">
      <img src="public/screenshots/widescreen-3.png" alt="Desktop Playlist View" /><br />
      <sub><strong>Adaptive Playlist View</strong> — Dominant-color extracted background and track metadata.</sub>
    </td>
  </tr>
</table>

### Mobile (PWA / Android TWA / Capacitor APK)

<table>
  <tr>
    <td width="25%" align="center">
      <img src="public/screenshots/mobile-1.png" alt="Mobile Home Hero" /><br />
      <sub><strong>Mobile Home</strong></sub>
    </td>
    <td width="25%" align="center">
      <img src="public/screenshots/mobile-6.png" alt="Mood and Language Discovery" /><br />
      <sub><strong>Mood &amp; Language</strong></sub>
    </td>
    <td width="25%" align="center">
      <img src="public/screenshots/mobile-3.png" alt="Mobile Playlist Detail" /><br />
      <sub><strong>Playlist Detail</strong></sub>
    </td>
    <td width="25%" align="center">
      <img src="public/screenshots/mobile-5.png" alt="Synced Lyrics Preview" /><br />
      <sub><strong>Synced Lyrics</strong></sub>
    </td>
  </tr>
</table>

---

## Architecture

```mermaid
flowchart TB
  subgraph Clients["Delivery Targets"]
    WEB["Web Browser (Next.js App Router)"]
    PWA["Installable PWA (manifest.json + SW + FCM)"]
    TWA["Android TWA (Bubblewrap + Custom Java)"]
    CAP["Capacitor Android APK (Release Tags)"]
    EL["Windows Desktop (Electron + NSIS)"]
  end

  subgraph Core["Next.js 14 Server & API Layer (Vercel / Standalone)"]
    UI["React 18 UI + MusicPlayerContext + AuthContext"]
    API["Route Handlers (app/api/*)"]
    CACHE["In-Memory TTL/LRU Cache + In-Flight Dedupe"]
    ADMIN["Signed Service Account REST Client (firebaseAdmin.js)"]
  end

  subgraph Providers["External Services & Providers"]
    SAAVN["JioSaavn API + DES-ECB Decryptor"]
    ITUNES["Apple iTunes Search & Lookup API"]
    LRCLIB["LRCLIB Synced LRC API"]
    YT["YouTube Official Embed Lookup"]
    FB["Firebase Auth / Firestore / FCM"]
    SMTP["Gmail SMTP (Nodemailer 2FA OTP)"]
    OR["OpenRouter Free Models (Push Curation)"]
  end

  WEB --> UI
  PWA --> UI
  TWA --> UI
  CAP --> UI
  EL --> UI

  UI --> API
  API --> CACHE
  API --> SAAVN
  API --> ITUNES
  API --> LRCLIB
  API --> YT
  API --> ADMIN
  ADMIN --> FB
  API --> SMTP
  API --> OR
  UI --> FB
```

---

## Core Features

### Playback & Audio Engine
- **Global Persistent Player** (`app/context/MusicPlayerContext.js`): Continuous cross-route audio playback with `localStorage` state restoration per user UID.
- **Multi-Quality Stream Resolution**: Supports `96kbps`, `160kbps`, and `320kbps` AAC/MP4 tiers from JioSaavn. Includes a zero-dependency pure-JavaScript FIPS 46-3 **DES-ECB** decoder (`app/lib/music/providers/desEcb.js`) as a fallback when Node's OpenSSL 3 runtime disables legacy `des-ecb`.
- **Dual-Deck Screen-Off Hardening**: Pre-enriches the next 3 queued tracks, preloads audio buffers, preserves `navigator.mediaSession.playbackState = 'playing'` across brief buffering gaps, handles `seekbackward` / `seekforward`, and re-syncs progress on screen unlock.
- **Variable Playback Speed & Controls**: Adjustable playback rate (`0.25x` to `10x`), shuffle, repeat, sleep timer, and Media Session lock-screen metadata/controls.
- **YouTube Official Embed Fallback**: Privacy-enhanced `youtube-nocookie.com` iframe resolution via `/api/music/youtube`.
- **Voice Search**: Web Speech API modal (`VoiceSearchModal.js`) supporting `en-IN`, `hi-IN`, `bn-IN`, and `en-US`, pausing/resuming active audio automatically while listening.

### Discovery, Lyrics & Social Sharing
- **Cross-Provider Enrichment**: Matches JioSaavn tracks against Apple iTunes to upgrade cover art to `1000x1000` and supply clearly marked `30s` AAC/M4A previews (`isPreviewOnly: true`).
- **Smart Radio & Queue Deduplication** (`app/lib/music/queueAlgorithm.js`): Builds queues from seed track genre, language, and followed artists using Indian phonetic folding and Levenshtein similarity to suppress duplicate variants (slowed/reverb, covers, remixes, lyrical versions).
- **Timestamped Synced Lyrics** (`app/lib/music/providers/lyrics.js`): Queries LRCLIB for synced `.lrc` lines (parsed into `{ timeSec, text }`) with JioSaavn plain lyrics fallback.
- **Dynamic Artwork Theming**: Extracts dominant album colors via `useDominantColor.js` and `/api/music/artwork-proxy` (host-allowlisted with CORS headers for safe canvas reads).
- **Share Card & Poster Generator** (`ShareModal.js`): Generates downloadable `9:16`, `1:1`, and `16:9` share graphics in three layouts (*Card*, *Poster*, *Paper*) with auto-dominant color, 5 presets, custom color picker, or custom image background, plus direct share actions for WhatsApp, Instagram, and Facebook.

### User Library & Offline Resilience
- **Cloud-Synced Library** (`app/lib/music/firestoreClient.js`): Stores per-user collections in Firestore (`musicFavorites`, `musicPlaylists`, `musicRecentlyPlayed`, `musicFollowedArtists`, `musicSettings`) mirrored locally for instant startup.
- **Custom & Smart Playlists**: Full CRUD, track reordering, cover/description/visibility editing, and deterministic smart playlists derived from listening history.
- **Rights-Cleared Download Utility** (`/api/music/download`): Checks server-side `yt-dlp` availability and enforces explicit `rightsConfirmed: true` gating before processing authorized or Creative Commons URLs.
- **Offline Runtime & Mini-Games** (`/offline`, `OfflineRuntime.js`, `OfflineMiniGames.js`): Precaches the offline route and its Next.js static chunks, falls back to inline offline HTML inside the Service Worker if uncached, and ships three canvas/interactive mini-games with persisted high scores: **Tempo Run**, **Beat Snake**, and **Memory Beat**.

### Auth, Notifications & Admin Console
- **Multi-Provider Firebase Auth** (`AuthContext.js`): Email/Password (configurable password policy rules), Phone OTP with reCAPTCHA, Google, Facebook, and Apple. Automatically falls back to `signInWithRedirect` + `getRedirectResult` inside Android TWA shells.
- **Email 2FA OTP** (`/api/auth/otp`): Generates SHA-256 hashed verification codes stored in Firestore (`authEmailOtps`) and dispatches styled HTML emails via Nodemailer Gmail SMTP.
- **FCM Push & AI-Assisted Curation** (`app/lib/notifications/pushService.js`): Supports Web Push and Android TWA notification delegation with background click routing. Includes a scheduled dispatcher (`1.5–4h` interval bounds) with IST monthly song deduplication and OpenRouter free-tier model fallbacks (`nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3.5-lightning:free`, `openrouter/free`, `google/gemma-4-31b-it:free`).
- **Role-Based Admin Console** (`/admin/*`): Protected by Firebase ID token verification checking Auth custom claims (`admin: true`, `role: 'admin'`) and Firestore flags (`app/lib/admin/adminAuth.js`). Manages overview metrics, users, Today's Trend, user concerns, push broadcasts, auth method toggles, password rules, and **remote Android APK URL + mandatory update version codes**.

---

## Tech Stack

### Frontend & UI
| Technology | Version | Role |
| --- | --- | --- |
| ![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white) | `^14.1.0` | App Router framework, SSR, standalone production server |
| ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB) | `^18.2.0` | UI components & Context state architecture |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8) | `^3.4.1` | Utility-first styling, PostCSS, Autoprefixer |
| ![Lucide](https://img.shields.io/badge/Lucide_Icons-F56565?style=flat-square&logo=lucide&logoColor=white) | `^0.344.0` | Consistent vector iconography (`lucide-react`) |
| ![Canvas API](https://img.shields.io/badge/HTML5_Canvas_%26_Audio-E34F26?style=flat-square&logo=html5&logoColor=white) | Native | Media playback, Media Session API, share cards, offline games |

### Backend, Data & Security
| Technology | Version | Role |
| --- | --- | --- |
| ![Firebase](https://img.shields.io/badge/Firebase-1F1F1F?style=flat-square&logo=firebase&logoColor=FFCA28) | `^10.8.0` | Auth, Cloud Firestore, Cloud Messaging (Web SDK + signed REST Admin) |
| ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white) | 18+ | Route handlers, `crypto`, pure-JS DES-ECB fallback, CLI scripts |
| ![Nodemailer](https://img.shields.io/badge/Nodemailer-22B573?style=flat-square&logo=gmail&logoColor=white) | `^10.6.5` | Gmail SMTP transport for 2FA email OTP delivery |
| ![Sharp](https://img.shields.io/badge/Sharp-99CC00?style=flat-square&logo=sharp&logoColor=000000) | `^0.35.6` | Server-side image processing (externalized in Next.js config) |

### Media Providers & External Services
| Service | Role |
| --- | --- |
| ![Music](https://img.shields.io/badge/JioSaavn_API-2BC5B4?style=flat-square&logo=musicbrainz&logoColor=white) | Primary catalog, search, charts, playlists, albums, artists, audio streams |
| ![Apple](https://img.shields.io/badge/Apple_iTunes_API-000000?style=flat-square&logo=apple&logoColor=white) | `1000x1000` artwork enrichment, metadata fallback, 30s previews |
| ![Lyrics](https://img.shields.io/badge/LRCLIB-1ED760?style=flat-square&logo=genius&logoColor=000000) | Timestamped `.lrc` synced lyrics and plain lyrics |
| ![YouTube](https://img.shields.io/badge/YouTube_NoCookie-FF0000?style=flat-square&logo=youtube&logoColor=white) | Privacy-enhanced official video embed resolution |
| ![OpenRouter](https://img.shields.io/badge/OpenRouter-6366F1?style=flat-square&logo=openai&logoColor=white) | Optional free-tier LLM copy/song curation for push notifications |

### Multi-Platform Delivery
| Platform | Tooling |
| --- | --- |
| ![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=flat-square&logo=pwa&logoColor=white) | Web App Manifest, Service Worker, Cache API, FCM Background Push |
| ![Android TWA](https://img.shields.io/badge/Android_TWA-3DDC84?style=flat-square&logo=android&logoColor=000000) | `@bubblewrap/cli`, `androidbrowserhelper:2.8.0`, Gradle, Java 8, Digital Asset Links |
| ![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?style=flat-square&logo=capacitor&logoColor=white) | Android native shell APK releases (tagged separately; runtime detection in web app) |
| ![Electron](https://img.shields.io/badge/Electron-42.3-191C24?style=flat-square&logo=electron&logoColor=9FEAF9) | Windows desktop wrapper (`electron-builder ^26.8.1`, NSIS installer) |

---

## Platform Delivery

### Comparison Matrix

| Capability | Web | PWA | Android TWA | Capacitor APK | Electron Desktop |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Source in `main` branch** | Yes | Yes | Yes (`android-twa/`) | Runtime hooks only* | Yes (`main.js`) |
| **Package / App ID** | — | `/?source=pwa` | `com.ganeshspace.musics` | `com.ganeshspace.musics` | `com.ganeshspace.musics` |
| **Distribution** | Vercel HTTPS | Browser Install | Signed `.apk` / `.aab` | GitHub Release `.apk` | Windows NSIS `.exe` |
| **Offline Route & Mini-Games** | Fallback | Precached SW | Precached SW | WebView / SW | Local standalone server |
| **Push Notifications (FCM)** | Web Push | Web Push | TWA Notification Delegation | Native / Web | Limited |
| **Battery Settings Bridge** | — | — | Native Java + `gsmusic://` | Native APK layer | — |
| **Mandatory Update Gate** | No | Auto-refresh | `TwaUpdateGate.js` | Release APK download | Rebuild installer |
| **OAuth Redirect Handling** | Popup | Popup | Redirect fallback | Native/WebView | Popup |

<sub>*Capacitor native project files (`android/`, `capacitor.config.*`) are not checked into this `main` branch; see <a href="#capacitor-native-android-releases">Capacitor Native Android Releases</a> below.</sub>

---

### Progressive Web App (PWA)

Configured via [`public/manifest.json`](public/manifest.json), [`app/layout.js`](app/layout.js), [`app/context/PwaInstallContext.js`](app/context/PwaInstallContext.js), and [`public/firebase-messaging-sw.js`](public/firebase-messaging-sw.js):

- **Display Modes**: `display: "standalone"` with `display_override: ["window-controls-overlay", "standalone", "minimal-ui"]`.
- **Icons**: Full PNG set from `72x72` through `512x512` plus `icon-maskable-512x512.png` (`purpose: "maskable"`).
- **App Shortcuts**: Direct launcher shortcuts to **Home** (`/musics`), **Explore** (`/musics/search`), and **Library** (`/musics/library`).
- **App Linking**: Declares `related_applications` for Play/Android package `com.ganeshspace.musics` (`prefer_related_applications: false`), paired with `navigator.getInstalledRelatedApps()` in `MobileInstallPrompt.js`.
- **Service Worker Strategy** (`gs-music-pwa-v3`):
  - Precaches `/offline`, `/manifest.json`, `/favicon.ico`, core icons, and up to 40 `/_next/static/*` chunks discovered from `/offline` HTML so the React mini-games hydrate cleanly with zero prior visit.
  - **Navigation requests**: Network-first, falling back to cached `/offline`, cached route, or an embedded self-contained `INLINE_OFFLINE_HTML` canvas game.
  - **Static assets** (`/icons/`, `/screenshots/`, `/_next/static/`, manifest, favicon): Cache-first with background fill on HTTP `200`.
  - **API & auth bypass**: Never intercepts `/api/`, `/_next/webpack`, or the SW script itself.
  - **FCM Push**: Dynamically initialized from URL query params passed during registration, supporting notification images and `notificationclick` window focus/navigation.

---

### Android TWA (Trusted Web Activity)

Located in [`android-twa/`](android-twa/), built with Google's **`@bubblewrap/cli`** and **`com.google.androidbrowserhelper:androidbrowserhelper:2.8.0`** (`minSdkVersion 24`, `targetSdkVersion 36`, `compileSdkVersion 36` in generated Gradle config).

#### Web-Side TWA Verification & Headers
- [`public/.well-known/assetlinks.json`](public/.well-known/assetlinks.json): Delegates `handle_all_urls` and `get_login_creds` to `com.ganeshspace.musics` using the release signing certificate SHA-256 fingerprint.
- [`next.config.mjs`](next.config.mjs): Serves `/.well-known/assetlinks.json` with `Content-Type: application/json; charset=utf-8`, `Access-Control-Allow-Origin: *`, and `Cache-Control: public, max-age=300`, and sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` on other routes.

#### Native Android Components (`com.ganeshspace.musics`)
> Note: Generated Gradle/Java sources under `android-twa/app/` and keystores/binaries are gitignored in [`.gitignore`](.gitignore) and regenerated via `npm run twa:setup`.

| Class | Responsibility |
| --- | --- |
| `LauncherActivity` | Extends Bubblewrap's launcher; checks battery optimization state for both **GS Music** and **Chrome**, renders a native flat setup screen with an animated equalizer canvas if restricted, and appends `twa_battery`, `twa_chrome_battery`, `twa_vc`, and `twa_v` query parameters to the launch URL. |
| `BatteryOptimizationHelper` | Queries `PowerManager.isIgnoringBatteryOptimizations()` for GS Music and Chrome (`com.android.chrome`, `.beta`, `.dev`). Opens OEM MIUI PowerKeeper settings first when resolvable, falling back to App Info (`ACTION_APPLICATION_DETAILS_SETTINGS`) and the system battery optimization list. |
| `BatterySettingsActivity` | Translucent helper activity handling custom URI intents (`gsmusic://battery-settings` and `gsmusic://chrome-battery-settings`) triggered directly from the web player UI. |
| `DelegationService` | Extends `TrustedWebActivityService` for Chrome TWA Notification Delegation (`POST_NOTIFICATIONS`). |

#### Permissions & Mandatory Updates
- **Manifest Permissions**: `INTERNET`, `POST_NOTIFICATIONS`, `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.
- **Update Enforcement** ([`TwaUpdateGate.js`](app/components/common/TwaUpdateGate.js)): Reads `twa_vc` / `twa_v` into `sessionStorage`, strips query parameters cleanly via `history.replaceState`, compares against live `latestApkVersionCode` from `/api/auth/settings`, pauses active audio, and redirects outdated TWA builds to `/app-update` (exempting `/app-update`, `/install-app`, `/success`, `/offline`, legal pages, and `/admin`). Web, desktop, iOS, and offline sessions are never blocked.

#### Building the TWA
```powershell
npm run twa:setup -- --domain https://your-deployed-domain.com --build
```
The automation script [`android-twa/setup-twa.mjs`](android-twa/setup-twa.mjs):
1. Creates or reads the local signing keystore at `android-twa/android.keystore` (pass custom credentials with `--store-pass` / `--key-pass`).
2. Writes the certificate SHA-256 fingerprint into `public/.well-known/assetlinks.json` (commit and redeploy before launching the APK so Chrome hides the URL bar).
3. Renders `android-twa/twa-manifest.json` from `twa-manifest.template.json` and runs Bubblewrap.
4. Injects required media/notification permissions and compiles `app-release-signed.apk` and `app-release-bundle.aab` when `--build` is specified.

---

### Capacitor Native Android Releases

Alongside the TWA setup in `android-twa/`, **GaneshSpace Music** ships direct Android APK releases built with **Capacitor** under package ID `com.ganeshspace.musics`.

- **Release Line / Git Tags in this repo**:
  `Capacitor_Version` → `GaneshSpace_Music_Capacitor_v1.9` → `GaneshSpace_Musics_Capacitor_v2.0` → `GaneshSpace_Musics_Capacitor_v2.1` → `gs_music_capacitor_apk_v2.2` → `gsneshspace_music_capacitor_apk_v2.3` → `ganeshspace_music_capacitor_v2.4`
- **Repository Scope Note**: The native Capacitor project files (`capacitor.config.*`, `android/`) are maintained separately from this `main` branch. The `main` branch provides the hosted web application, download/install portal ([`/install-app`](app/install-app/page.js)), and runtime integration hooks:
  - [`OpenInAppPrompt.js`](app/components/common/OpenInAppPrompt.js) detects `window.Capacitor?.isNativePlatform?.()`, `android-app://` referrers, and standalone display modes so mobile web prompts are automatically suppressed inside the native shell.
  - On standard Android mobile browsers, it builds an `intent://` deep link targeting `com.ganeshspace.musics` with an automatic fallback redirect to the configured `apkDownloadUrl` from `/api/auth/settings` (defaulting to GitHub Releases).
- **Distribution**: Downloadable via `/install-app` (`GS_Music.apk`) and manageable from `/admin/settings` without redeploying the web app.

---

### Electron Desktop (Windows)

Defined in [`main.js`](main.js) and `package.json` (`build` configuration for `electron-builder`):

- **Runtime**: Allocates an ephemeral free localhost port via Node's `net` module, spawns `next dev` when unpackaged or `.next/standalone/server.js` in production (`NODE_ENV=production`, `HOSTNAME=127.0.0.1`), waits for TCP readiness, and opens a `1280x800` `BrowserWindow` with `contextIsolation: true` and `nodeIntegration: false`.
- **Clean Shutdown**: Kills the spawned Next.js server tree (`taskkill /f /t` on Windows, `SIGTERM` on Unix) on `will-quit`.
- **Packaging**: Targets Windows **NSIS** installer (`dist/`), bundling `main.js`, `.next/standalone/**/*`, `.next/static/**/*`, and `public/**/*`.

```powershell
# Run in Electron dev mode
npm run electron:dev

# Build unpacked desktop directory
npm run pack

# Build Windows NSIS installer
npm run dist
```

---

## API Reference

All routes are Next.js App Router handlers located under `app/api/`.

### Music & Media
| Method & Endpoint | Description |
| --- | --- |
| `GET /api/music/home` | Curated home feed sections, hero banners, and trending tracks |
| `GET /api/music/home/more` | Paginated home discovery sections |
| `GET /api/music/search` | Unified search across songs, albums, artists, and playlists |
| `GET /api/music/song/[id]` | Song metadata, stream quality map, and iTunes enrichment |
| `GET /api/music/album/[id]` | Album details and full tracklist |
| `GET /api/music/artist/[id]` | Artist profile, top tracks, and albums |
| `GET /api/music/artists/top` | Top artists by language/region |
| `GET /api/music/artists/related` | Related artist recommendations |
| `GET /api/music/playlist/[id]` | Playlist metadata and tracklist |
| `GET /api/music/mood` | Mood & genre discovery feeds |
| `GET /api/music/just-arrived` | New releases feed |
| `GET /api/music/you-may-like` | Personalized recommendation rows |
| `GET /api/music/queue/next` | Algorithmic radio queue continuation |
| `GET /api/music/lyrics` | Timestamped LRC / plain lyrics resolution (LRCLIB + JioSaavn) |
| `GET /api/music/artwork-proxy` | Host-allowlisted image proxy with CORS headers for canvas theming/sharing |
| `GET /api/music/youtube` | Resolves official YouTube `videoId` for privacy-enhanced embeds |
| `GET /api/music/stats` | Aggregated listening stats |
| `GET / POST /api/music/download` | Checks `yt-dlp` availability and processes rights-cleared media URLs |
| `GET / POST /api/music/song-download` | Track download helper endpoint |

### Auth, Notifications & Support
| Method & Endpoint | Description |
| --- | --- |
| `GET /api/auth/settings` | Live auth provider flags, password policy, APK URL, and required TWA version code |
| `POST /api/auth/otp` | Sends and verifies SHA-256 hashed email 2FA OTPs via Nodemailer SMTP |
| `POST /api/notifications/register` | Registers device FCM push token |
| `POST /api/notifications/heartbeat` | Updates active device presence metadata |
| `GET /api/notifications/devices` | Lists registered notification devices |
| `POST /api/notifications/send-random` | Dispatches scheduled/random song drop notifications with dedupe |
| `POST /api/support/concern` | Submits user support or bug report concerns |

### Admin (Bearer Firebase ID Token + Admin Role Required)
| Method & Endpoint | Description |
| --- | --- |
| `GET /api/admin/me` | Verifies active caller admin claims/status |
| `GET /api/admin/overview` | Aggregated dashboard statistics |
| `GET /api/admin/users` | Paginated user listing |
| `GET / PATCH / DELETE /api/admin/users/[uid]` | User inspection, moderation, ban/role updates |
| `GET / POST /api/admin/trends` | Today's Trend curation and management |
| `GET /api/admin/concerns` | List submitted user concerns |
| `PATCH / DELETE /api/admin/concerns/[id]` | Update status or resolve concerns |
| `GET / POST /api/admin/notifications` | Inspect and broadcast FCM push notifications |
| `GET / PUT /api/admin/settings` | Read/update auth toggles, password rules, APK URL, and TWA version gate |

---

## Project Structure

```text
GaneshSpace-Musics/
├── app/
│   ├── admin/                  # Admin Console pages (dashboard, users, trends, concerns, notifications, settings)
│   ├── api/                    # Next.js Route Handlers (music, auth, notifications, support, admin)
│   ├── app-update/             # Mandatory Android TWA update gate & post-download screens
│   ├── components/
│   │   ├── admin/              # AdminShell, AdminGuard, DashboardView, skeletons
│   │   ├── auth/               # AuthGuard, CookieConsentBanner, PushNotificationPrompt
│   │   ├── common/             # OfflineRuntime, OfflineMiniGames, TwaUpdateGate, Install/Battery modals
│   │   ├── legal/              # LegalShell, ConcernForm
│   │   └── music/              # Player, LyricsPanel, ShareModal, VoiceSearch, Navbar, cards, sections
│   ├── context/                # AuthContext, MusicPlayerContext, PwaInstallContext
│   ├── hooks/music/            # useDominantColor
│   ├── install-app/            # Play-Store-style Android APK download & preview gallery
│   ├── language/               # Language picker & dynamic language feeds
│   ├── lib/
│   │   ├── admin/              # adminAuth (RBAC verification), adminClient, adminUsers
│   │   ├── auth/               # authSettings (defaults/normalization), otpEmailTemplate
│   │   ├── music/              # cache, musicService, queueAlgorithm, firebaseAdmin, firestoreClient
│   │   │   └── providers/      # jiosaavn, desEcb, itunes, lyrics
│   │   └── notifications/      # fcmClient, pushService (OpenRouter + IST dedupe scheduler)
│   ├── musics/                 # Home, search, library, song, album, artist, playlist, mood, language
│   ├── offline/                # Branded offline fallback & mini-games page
│   ├── (account & legal)/      # login, signup, profile, preferences, setting, dashboard, concerns, privacy, terms
│   ├── firebase.js             # Firebase client SDK initialization
│   ├── layout.js               # Root metadata, providers, global player & runtimes
│   └── page.js                 # Re-exports ./musics/page
├── android-twa/
│   ├── setup-twa.mjs           # Automated keystore, assetlinks, Bubblewrap & Gradle build CLI
│   ├── twa-manifest.template.json
│   ├── README.md               # TWA-specific build & screen-off test guide
│   └── ...                     # (Generated Android project, keystores & APKs are gitignored)
├── public/
│   ├── .well-known/assetlinks.json
│   ├── icons/                  # 72–512px PNG icons, maskable icon, brand logos
│   ├── screenshots/            # Mobile & widescreen preview screenshots
│   ├── firebase-messaging-sw.js # Combined PWA caching + offline fallback + FCM SW
│   └── manifest.json           # Web App Manifest with shortcuts & related_applications
├── scripts/
│   └── grant-admin.mjs         # CLI to grant Firebase custom claim + Firestore admin role
├── main.js                     # Electron desktop main process
├── next.config.mjs             # Standalone output, Firebase auth rewrites, COOP & assetlinks headers
├── tailwind.config.js          # Tailwind configuration
└── package.json                # Scripts & Electron Builder config
```

---

## Getting Started

### Prerequisites
- **Node.js** `18+` and `npm`
- **Firebase project** with Authentication, Cloud Firestore, and Cloud Messaging enabled
- *(Optional)* **Java JDK + Android SDK** (`@bubblewrap/cli` downloads/caches tooling automatically when running `twa:setup`)
- *(Optional)* **`yt-dlp`** on `PATH` for server-side rights-cleared media utility

### 1. Install Dependencies
```bash
git clone https://github.com/ganeshkaity/GaneshSpace-Musics.git
cd GaneshSpace-Musics
npm install
```

### 2. Configure Environment Variables
Create a `.env.local` file in the repository root with the following variables (never commit real secrets or `firebase-service-account.json`):

| Variable | Required | Description |
| --- | :---: | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Auth domain (also powers `/__/auth/*` rewrites in `next.config.mjs`) |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | FCM sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase Web app ID |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | No | Firebase Analytics measurement ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Push | Web Push VAPID public key for FCM |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Admin* | Path to local service account JSON (default: `firebase-service-account.json`) |
| `FIREBASE_SERVICE_ACCOUNT` | Admin* | Raw JSON or base64 service account string (for serverless hosts) |
| `FIREBASE_CLIENT_EMAIL` | Admin* | Service account client email (alternative to JSON file) |
| `FIREBASE_PRIVATE_KEY` | Admin* | Service account PEM private key with `\n` escapes |
| `ADMIN_GMAIL_EMAIL` | OTP | Gmail address used by Nodemailer for 2FA email OTP |
| `ADMIN_GMAIL_APP_PASSWORD` | OTP | Gmail App Password for SMTP |
| `OPENROUTER_API_KEY` | No | Optional API key for AI-curated push notification copy |
| `NEXT_SECRET_IMGBB_API_KEY` | No | Optional ImgBB upload key |
| `JIOSAAVN_API_BASE_URL` | No | Optional custom JioSaavn wrapper base URL |
| `JIOSAAVN_API_FALLBACK_URLS` | No | Optional comma-separated fallback wrapper URLs |

<sub>*Provide service account credentials via one method: local file path, `FIREBASE_SERVICE_ACCOUNT`, or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`.</sub>

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Grant Admin Access
After signing up an account in the app, grant it both Firebase Auth custom claims and Firestore admin privileges:
```bash
npm run admin:grant -- user@example.com
```

### 5. Build for Production
```bash
npm run build
npm run start
```
The production build uses `output: 'standalone'` in [`next.config.mjs`](next.config.mjs), making it compatible with Vercel, Docker, and the Electron desktop wrapper.

---

## Security & Hygiene Notes

- `firebase-service-account.json`, `.env*.local`, Android keystores (`*.keystore`, `*.jks`), and compiled binaries (`*.apk`, `*.aab`) are excluded via [`.gitignore`](.gitignore).
- If publishing the Android TWA to Google Play with Play App Signing, add the **Play App Signing key SHA-256** to `sha256_cert_fingerprints` in [`public/.well-known/assetlinks.json`](public/.well-known/assetlinks.json).
- `/api/music/artwork-proxy` strictly allowlists image host suffixes (`saavncdn.com`, `jiosaavn.com`, `mzstatic.com`, `apple.com`, `ytimg.com`).
- `/api/music/download` requires explicit `rightsConfirmed: true` and is intended strictly for authorized, user-owned, or Creative Commons media URLs.

---

## Third-Party Disclaimer

GaneshSpace Music is an independent software project for streaming metadata aggregation, playback UX, and multi-platform web/mobile architecture. All trademarks, music tracks, lyrics, and artwork belong to their respective rights holders and upstream providers.

---

## Author

**Ganesh Kaity** — [@ganeshkaity](https://github.com/ganeshkaity)

If you have feedback or issues, open an issue in the repository or submit one through the in-app [`/concerns`](app/concerns/page.js) portal.
