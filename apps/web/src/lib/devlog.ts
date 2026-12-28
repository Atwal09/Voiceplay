/**
 * Dev-only diagnostics: keeps the last console errors/warnings and uncaught
 * exceptions on `window.__vpErrors` so they can be inspected during browser tests.
 * Compiled out of production builds.
 */
type Entry = { kind: string; text: string; at: number };

declare global {
  interface Window {
    __vpErrors?: Entry[];
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const entries: Entry[] = [];
  window.__vpErrors = entries;
  const push = (kind: string, args: unknown[]) => {
    entries.push({ kind, text: args.map((a) => (a instanceof Error ? a.stack ?? a.message : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })())).join(' ').slice(0, 1500), at: Date.now() });
    if (entries.length > 200) entries.shift();
  };
  for (const kind of ['error', 'warn'] as const) {
    const original = console[kind].bind(console);
    console[kind] = (...args: unknown[]) => {
      push(kind, args);
      original(...args);
    };
  }
  window.addEventListener('error', (e) => push('uncaught', [e.message, e.error]));
  window.addEventListener('unhandledrejection', (e) => push('rejection', [e.reason]));
}

export {};
