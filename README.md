# VoicePlay

A voice-chat social platform: join live voice rooms with up to 21 seats, send animated 3D gifts, play games, climb leaderboards — with real 3D characters that walk in from the side of the screen as your guide.

Built as an app first (this repo). The admin panel is the next step and is not part of this repo yet.

## Monorepo layout

| Path           | What                                                                        |
| -------------- | --------------------------------------------------------------------------- |
| `apps/web`     | The app. Vite 7 + React 19 + TypeScript, Tailwind v4, React Three Fiber + three (characters and gifts), motion, zustand, TanStack Query, i18next (English + Arabic, full RTL), socket.io-client. |
| `services/api` | Node API. Express 5 + PostgreSQL, socket.io realtime, JWT access/refresh sessions, zod validation. |
| `apps/web/android` | The Android app project (Capacitor). It packages the same web app as a native APK — there is no separate mobile code base. |

## Run it

Requirements: Node 24+ and pnpm.

```bash
pnpm install
pnpm seed     # once: creates the schema, demo accounts, gift catalog, coin packages, VIP plans, achievements
pnpm dev      # starts the API (:4010) and the app (:5173)
```

Open <http://localhost:5173>.

- **Database** — zero config by default: an embedded PostgreSQL starts with the API (port `54329`, data in `services/api/.data/`). To use your own PostgreSQL instead, copy `.env.example` to `services/api/.env` and set `DATABASE_URL`. Migrations apply automatically on start.
- **Demo account** — `layla@demo.voiceplay.app` / `Demo1234!` (also `omar`, `zayn`, `sara`, `adam`, `nour`, `leo`, `mira` with the same password).
- **Sign-up / sign-in** — phone OTP, email, Google and Facebook. In development the OTP code is always `123456` (it is also printed in the API console).
- A brand-new account goes through onboarding: pick a 3D guide, then the guide walks in from the edge of the screen and gives a tour that points at the real UI.

### Scripts

| Command                                      | Does                                                     |
| -------------------------------------------- | -------------------------------------------------------- |
| `pnpm dev`                                   | API + app in watch mode                                  |
| `pnpm typecheck`                             | Type-check both packages                                 |
| `pnpm build`                                 | Production builds                                        |
| `pnpm seed`                                  | (Re)seed catalog + demo data — safe to re-run            |
| `pnpm --filter @voiceplay/api smoke`         | 70 end-to-end API checks (needs the API running on :4010) |
| `pnpm --filter @voiceplay/api reset`         | Reset the database                                       |

## Configuration

Everything optional lives in `services/api/.env` (see `.env.example`). Defaults are fine for local development.

| Variable                                   | Needed for                                                   |
| ------------------------------------------ | ------------------------------------------------------------ |
| `DATABASE_URL`                             | Using your own PostgreSQL (empty = embedded database)        |
| `PORT`, `PUBLIC_URL`, `WEB_URL`            | Server addresses                                             |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`  | **Change before deploying**                                  |
| `OTP_DEV_CODE`                             | Fixed OTP in development                                     |
| `MAIL_PROVIDER` + `SMTP_URL` + `MAIL_FROM` | Real e-mail OTP / verification mails                         |
| `SMS_PROVIDER` + `TWILIO_*`                | Real SMS OTP                                                 |
| `GOOGLE_CLIENT_ID`, `FACEBOOK_APP_ID/SECRET` (+ matching `VITE_*` in `apps/web/.env`) | Social sign-in |
| `ZEGO_APP_ID`, `ZEGO_SERVER_SECRET`        | Scalable voice rooms. Without it, rooms use browser WebRTC (peer-to-peer), which is fine for small rooms on localhost/HTTPS |

## Free hosted preview

The repo includes a no-cost preview setup: AWS Amplify for the web app, Render Free for the Express/Socket.IO API, and Neon Free for PostgreSQL. Use the provider-generated URLs until you have a domain. This is for demos, not production:

- Render Free can sleep after 15 minutes without traffic, and waking it can take about a minute. Its local filesystem is temporary, so uploaded avatars and covers are lost when the service restarts or sleeps.
- Neon Free pauses idle compute and has a 1 GB database limit per project.
- The API seeds demo data on startup. Email/SMS OTP needs a configured delivery provider; demo accounts are for testing only.

See [docs/deployment.md](docs/deployment.md) for setup steps and environment variables.

## Android app

The same web app is packaged as a native Android app with [Capacitor](https://capacitorjs.com). You keep developing in the browser with `pnpm dev` and instant reload; whenever you want to test on a phone, build an APK from the current code.

You need Android Studio (or the Android SDK) and JDK 21 — `scripts/android.mjs` picks Android Studio's bundled JDK automatically if your `JAVA_HOME` is older.

| Command            | Does                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm android:apk` | Builds the web app for Android and produces a debug APK at `apps/web/android/app/build/outputs/apk/debug/app-debug.apk` |
| `pnpm android:run` | Builds, installs and launches on a phone or emulator connected over USB/adb                 |
| `pnpm android:live`| Installs once, then the phone loads straight from the dev server, so edits show instantly. Needs `pnpm dev:web:lan` and the phone on the same Wi-Fi. The microphone does not work in this mode — build an APK to test voice. |
| `pnpm android:open`| Opens the Android project in Android Studio                                                  |

### Pointing the phone at the API

Inside the app there is no dev-server proxy, so the phone must reach the API by address. `apps/web/.env.android` holds `VITE_API_URL`; it defaults to the emulator address. For a real phone create `apps/web/.env.android.local` (not committed) with **one** of:

| Situation        | `VITE_API_URL`                          | Also                                                                                                 |
| ---------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| USB cable only   | `http://127.0.0.1:4010`                 | run `adb reverse tcp:4010 tcp:4010` each time the phone is plugged in                                |
| Same Wi-Fi       | `http://<your-computer-ip>:4010`        | Windows may ask once to let Node through the firewall. Voice between the phone and other devices needs this option. |
| Deployed API     | `https://your-api-domain`               | Recommended for real use. With https the app keeps its strict security settings.                     |

To install: enable Developer options and USB debugging on the phone, then `adb install -r <path to apk>` (or just `pnpm android:run`). The first build downloads Gradle and takes a few minutes; later builds take under a minute.

### What Android adds

- **Back button / back gesture** — closes the top sheet, dialog, gift animation or the tour first; otherwise steps back through the app; at the first screen it minimises the app.
- **Voice rooms** — the microphone permission prompt, and the screen stays on while you are inside a room.
- **Status bar** in the app's dark theme, a native splash screen with the VoicePlay logo, portrait orientation, and the keyboard pushes the content up instead of covering it.
- Share links (`VITE_WEB_URL`) point at the public web app rather than inside the Android shell.

### Android notes and limits

- The APK is a **debug build** signed with the debug key — fine for testing and sideloading. For the Play Store, create a release keystore, build an AAB, and switch off `webContentsDebuggingEnabled` in `capacitor.config.ts`.
- Audio pauses when the app goes to the background; keeping a voice room alive in the background needs a foreground service (not built yet).
- Google and Facebook sign-in on Android need the native SDKs; until then use phone or e-mail.
- iOS uses the same setup (requires a Mac with Xcode).

## What the app does

- **Live voice rooms** — 21 seats (host + 20 mics), mic requests, mute / lock seat / kick / ban, room chat, moderators, room backgrounds, a mini player that keeps audio playing while you browse.
- **3D gifts** — a gift is a real 3D model: the box drops in, shakes, pops open, and the gift rises out with a light beam, ring, sparkles and confetti, full-screen.
- **3D guide characters** — procedural rigged toon characters (no external model files) with facial expressions, a pose animator, and gestures that point at the UI being explained. They walk in, talk through a speech bubble, and walk out.
- **Wallet & VIP** — coin packages (demo checkout), gems, transaction history, withdraw requests, VIP plans with levels and badges.
- **Rewards** — daily check-in streak (7 days), spin wheel (server-authoritative), daily missions, achievements, XP and levels.
- **Games** — Tic-Tac-Toe, Rock Paper Scissors, Quiz Battle, Word Guess: quick match, play against the computer, or challenge a friend.
- **Social** — profiles with uploaded photos or a 3D avatar, follow, friends and requests, direct messages with live typing indicators and tappable notification toasts, room invites.
- **Leaderboards, notifications, settings** (language, reduced motion, sound, privacy, sessions).
- **Arabic + English** — full right-to-left mirroring, including 3D gestures, layouts and the tutorial.
- **Security & moderation** — rotating refresh tokens with reuse detection, rate limiting, blocked words, reports, blocks, audit log.

## Demo-only or not built yet

- **Payments**: the checkout is a demo flow (no real money). A real gateway (Stripe / in-app purchases) still needs to be wired.
- **Ludo** is listed as coming soon. **Agency / agent / host centre** is not built yet.
- **Super admin panel** — next phase.
- Voice uses peer-to-peer WebRTC unless ZEGO keys are provided; microphone access needs `localhost` or HTTPS.
