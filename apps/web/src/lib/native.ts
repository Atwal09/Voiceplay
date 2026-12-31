import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { closeTopOverlay } from '@/components/ui/Overlays';

/** True inside the Android / iOS app shell (Capacitor); false in a browser tab. */
export const isNativeApp = () => Capacitor.isNativePlatform();

/**
 * Android specifics, wired once at start-up: status bar colours and the hardware / gesture back
 * button, which closes the topmost overlay first and otherwise steps back through the app.
 */
export async function initNativeApp() {
  if (!isNativeApp()) return;
  const [{ App }, { StatusBar, Style }] = await Promise.all([import('@capacitor/app'), import('@capacitor/status-bar')]);
  await StatusBar.setStyle({ style: Style.Light }).catch(() => {}); // dark icons on a cream background
  await StatusBar.setBackgroundColor({ color: '#FDFBF6' }).catch(() => {});
  await App.addListener('backButton', () => {
    if (closeTopOverlay()) return;
    // react-router keeps the app's own position in history.state.idx (0 = first screen).
    const idx = (window.history.state?.idx ?? 0) as number;
    if (idx > 0) window.history.back();
    else void App.minimizeApp();
  });
}

/** Keep the screen on while `active`: a live voice room drops when the phone goes to sleep. */
export function useKeepAwake(active: boolean) {
  useEffect(() => {
    if (!active || !isNativeApp()) return;
    let alive = true;
    const load = () => import('@capacitor-community/keep-awake');
    void load().then(({ KeepAwake }) => {
      if (alive) void KeepAwake.keepAwake();
    });
    return () => {
      alive = false;
      void load().then(({ KeepAwake }) => KeepAwake.allowSleep());
    };
  }, [active]);
}

/** Hide the native splash once the web app has painted its own first frame. */
export function hideNativeSplash() {
  if (!isNativeApp()) return;
  requestAnimationFrame(() => setTimeout(() => void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide()), 350));
}
