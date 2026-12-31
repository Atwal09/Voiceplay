import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { unlockAudio } from './lib/audio';
import './lib/devlog';
import { initNativeApp, hideNativeSplash } from './lib/native';
import '@/styles/global.css';
import '@/i18n';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

function showChunkReloadPrompt() {
  const screen = document.createElement('div');
  screen.setAttribute('role', 'alert');
  screen.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;gap:16px;background:#FDFBF6;color:#26211b;text-align:center;padding:24px;font:500 16px system-ui';
  const message = document.createElement('p');
  message.textContent = "VoicePlay couldn't load this screen. Reload to try again.";
  const button = document.createElement('button');
  button.textContent = 'Reload VoicePlay';
  button.style.cssText = 'justify-self:center;border:0;border-radius:12px;background:#8c6239;color:white;padding:12px 20px;font:600 14px system-ui';
  button.addEventListener('click', () => window.location.reload());
  screen.append(message, button);
  document.body.append(screen);
}

// Recover if an open tab requests a lazy-loaded chunk removed by a newer deployment.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'voiceplay:chunk-reload-at';
  let lastReload: number;
  try {
    lastReload = Number(sessionStorage.getItem(key)) || 0;
  } catch (error) {
    console.error('Could not read the app reload state.', error);
    showChunkReloadPrompt();
    return;
  }

  if (Date.now() - lastReload < 15_000) {
    showChunkReloadPrompt();
    return;
  }

  try {
    sessionStorage.setItem(key, String(Date.now()));
  } catch (error) {
    console.error('Could not save the app reload state.', error);
    showChunkReloadPrompt();
    return;
  }
  window.location.reload();
});

function Root() {
  // Unlock WebAudio on the first gesture (mobile browsers require it).
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Keep the viewport height stable on mobile browsers.
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 800));
  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--vh', `${vh}px`);
  }, [vh]);

  return (
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);

// Inside the Android app: style the system bars, hook the back button, then drop the native splash.
void initNativeApp();
hideNativeSplash();
