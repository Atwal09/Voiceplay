import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Address of the API the app is built against. scripts/android.mjs exports VITE_API_URL from
 * .env.android (overridable in .env.android.local) before running any Capacitor command.
 */
const apiUrl = (process.env.VITE_API_URL ?? '').replace(/\/+$/, '');
// A plain-http API (a development machine on the local network) needs cleartext traffic and mixed
// content allowed, because the app itself is served from https://localhost. Production APIs are https.
const insecure = apiUrl.startsWith('http://');
// `pnpm android:live` sets this so the phone loads straight from the dev server and shows edits at once.
const liveUrl = (process.env.VP_LIVE_URL ?? '').replace(/\/+$/, '');

const config: CapacitorConfig = {
  appId: 'app.voiceplay.mobile',
  appName: 'VoicePlay',
  webDir: 'dist',
  // Against a plain-http API the app is served from http://localhost as well: a secure page would
  // silently upgrade http images to https and drop them. localhost stays a secure context, so the
  // microphone keeps working. A https API gets the regular https://localhost origin.
  server: liveUrl
    ? { url: liveUrl, cleartext: true }
    : {
        androidScheme: insecure ? 'http' : 'https',
        cleartext: insecure,
      },
  android: {
    backgroundColor: '#100D1B',
    allowMixedContent: insecure,
    // Android 15+ draws edge-to-edge; let Capacitor keep the page clear of the system bars.
    adjustMarginsForEdgeToEdge: 'auto',
    // Inspect the WebView from Chrome (chrome://inspect) while developing. Turn off for store builds.
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false, // the web app hides it once its own splash has painted
      backgroundColor: '#100D1B',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
