// Builds the web app for Android and drives the native project (Capacitor + Gradle).
//
//   node scripts/android.mjs sync    build the web app for Android and copy it into android/
//   node scripts/android.mjs apk     sync, then build a debug APK you can install on a phone
//   node scripts/android.mjs run     sync, then install and launch on a connected phone or emulator
//   node scripts/android.mjs live    install once, then load straight from the dev server (edits show at once; no microphone)
//   node scripts/android.mjs open    open the android/ project in Android Studio
//   node scripts/android.mjs logs    follow the app's console output on a connected device
//
// Settings come from .env.android, overridden by .env.android.local (VITE_API_URL at minimum).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(web, 'android');
const command = process.argv[2] ?? 'sync';
const studioJbr = process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Android', 'Android Studio', 'jbr') : null;

function readEnv(file) {
  const full = path.join(web, file);
  const out = {};
  if (!existsSync(full)) return out;
  for (const line of readFileSync(full, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

const env = { ...process.env, ...readEnv('.env.android'), ...readEnv('.env.android.local') };
if (!env.VITE_API_URL) {
  console.error('VITE_API_URL is not set. Add it to apps/web/.env.android.local (see .env.android).');
  process.exit(1);
}

function run(label, bin, args, opts = {}) {
  console.log(`\n▸ ${label}`);
  const result = spawnSync(bin, args, { stdio: 'inherit', cwd: web, ...opts, env: { ...env, ...opts.env } });
  if (result.status !== 0) {
    console.error(`\n"${label}" failed (exit ${result.status ?? result.signal}).`);
    process.exit(result.status ?? 1);
  }
}

/** Gradle needs JDK 21+: prefer a JAVA_HOME that qualifies, otherwise Android Studio's bundled one. */
function javaHome() {
  const candidates = [process.env.JAVA_HOME, studioJbr, process.env.ANDROID_STUDIO_JBR].filter(Boolean);
  for (const home of candidates) {
    const probe = spawnSync(path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'), ['-version'], { encoding: 'utf8' });
    const major = Number(/version "(\d+)/.exec(`${probe.stdout}${probe.stderr}`)?.[1] ?? 0);
    if (major >= 21) return home;
  }
  console.warn('Warning: no JDK 21+ found. Install one (or Android Studio) and set JAVA_HOME.');
  return process.env.JAVA_HOME ?? '';
}

const node = process.execPath;
const bin = (pkgFile) => path.join(web, 'node_modules', pkgFile);

function sync() {
  run('Building the web app for Android', node, [bin('vite/bin/vite.js'), 'build', '--mode', 'android']);
  run('Syncing web assets and plugins into the Android project', node, [bin('@capacitor/cli/bin/capacitor'), 'sync', 'android']);
}

switch (command) {
  case 'sync':
    sync();
    break;
  case 'apk':
    sync();
    run('Building debug APK (Gradle)', process.platform === 'win32' ? 'cmd.exe' : path.join(android, 'gradlew'), process.platform === 'win32' ? ['/c', 'gradlew.bat', 'assembleDebug'] : ['assembleDebug'], {
      cwd: android,
      env: { JAVA_HOME: javaHome() },
    });
    console.log(`\nAPK: ${path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')}`);
    console.log('Install on a phone with USB debugging on:  adb install -r <path to apk>');
    break;
  case 'run':
    sync();
    run('Installing and launching on a device or emulator', node, [bin('@capacitor/cli/bin/capacitor'), 'run', 'android'], {
      env: { JAVA_HOME: javaHome() },
    });
    break;
  case 'live': {
    // Live mode: the phone loads the app from the dev server, so edits appear without a new APK.
    // It needs "pnpm dev:web:lan" (dev server reachable on the Wi-Fi) and a phone on the same network.
    const lan = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    if (!lan) {
      console.error('Could not find this computer\'s Wi-Fi (IPv4) address.');
      process.exit(1);
    }
    const url = `http://${lan}:5173`;
    console.log(`Live mode: the phone will load the app from ${url}.`);
    console.log('Start the dev server with "pnpm dev:web:lan" and keep the phone on the same Wi-Fi.');
    console.log('The microphone does not work in live mode (plain http); build an APK with "pnpm android:apk" to test voice.');
    run('Syncing the Android project in live mode', node, [bin('@capacitor/cli/bin/capacitor'), 'sync', 'android'], { env: { VP_LIVE_URL: url } });
    run('Installing and launching on a device or emulator', node, [bin('@capacitor/cli/bin/capacitor'), 'run', 'android'], {
      env: { JAVA_HOME: javaHome(), VP_LIVE_URL: url },
    });
    break;
  }
  case 'open':
    run('Opening Android Studio', node, [bin('@capacitor/cli/bin/capacitor'), 'open', 'android']);
    break;
  case 'logs':
    run('Following the app console (Ctrl+C to stop)', 'adb', ['logcat', '-s', 'chromium', 'Capacitor:V', 'Capacitor/Console:V', 'capacitor:V']);
    break;
  default:
    console.error(`Unknown command "${command}". Use sync | apk | run | open | logs.`);
    process.exit(1);
}
