import { useAuthStore } from '@/stores/auth';

/**
 * Where the API lives. Empty in the browser, where calls go to the same origin through the dev proxy
 * or a reverse proxy. Inside the Android app there is no proxy, so VITE_API_URL is the API's absolute
 * address (for example https://api.voiceplay.app).
 */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
export const API_BASE = `${API_ORIGIN}/api/v1`;

/** Public address of the web app, used for links that are shared outside of it. */
export const WEB_ORIGIN = (import.meta.env.VITE_WEB_URL ?? '').replace(/\/+$/, '') || window.location.origin;
export const webUrl = (p: string) => `${WEB_ORIGIN}${p}`;

const BASE = API_BASE;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Options = { noAuth?: boolean; rawBody?: BodyInit; headers?: Record<string, string>; signal?: AbortSignal };

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const { refreshToken, setTokens, logoutLocal } = useAuthStore.getState();
  if (!refreshToken) return false;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) throw new Error('refresh failed');
        const data = (await res.json()) as { accessToken: string; refreshToken: string; user?: unknown };
        setTokens(data.accessToken, data.refreshToken);
        return true;
      } catch {
        logoutLocal();
        return false;
      } finally {
        setTimeout(() => (refreshing = null), 0);
      }
    })();
  }
  return refreshing;
}

export async function api<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const doFetch = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = { accept: 'application/json', ...(opts.headers ?? {}) };
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    } else if (opts.rawBody !== undefined) payload = opts.rawBody;
    if (token && !opts.noAuth) headers.authorization = `Bearer ${token}`;
    return fetch(`${BASE}${path}`, { method, headers, body: payload, signal: opts.signal, credentials: 'include' });
  };

  let res = await doFetch(useAuthStore.getState().accessToken);
  if (res.status === 401 && !opts.noAuth && useAuthStore.getState().refreshToken) {
    const ok = await tryRefresh();
    if (ok) res = await doFetch(useAuthStore.getState().accessToken);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(res.status, err?.message ?? `Request failed (${res.status})`, err?.code, err?.details);
  }
  return data as T;
}

export const get = <T>(path: string, opts?: Options) => api<T>('GET', path, undefined, opts);
export const post = <T>(path: string, body?: unknown, opts?: Options) => api<T>('POST', path, body, opts);
export const patch = <T>(path: string, body?: unknown, opts?: Options) => api<T>('PATCH', path, body, opts);
export const put = <T>(path: string, body?: unknown, opts?: Options) => api<T>('PUT', path, body, opts);
export const del = <T>(path: string, opts?: Options) => api<T>('DELETE', path, undefined, opts);

/** Turn a stored image path into something loadable in the current context. */
export const apiUrl = (p: string | null | undefined) => {
  if (!p) return null;
  if (p.startsWith('preset:')) return null;
  if (API_ORIGIN) {
    // The API is on another host: uploaded files live there, but the API may advertise them under a
    // name this device cannot reach (its own PUBLIC_URL), so rebuild the link from the path alone.
    if (p.startsWith('http')) {
      try {
        const u = new URL(p);
        return u.pathname.startsWith('/uploads/') ? `${API_ORIGIN}${u.pathname}${u.search}` : p;
      } catch {
        return p;
      }
    }
    return p.startsWith('/') ? `${API_ORIGIN}${p}` : p;
  }
  // Same origin: through the Vite proxy / reverse proxy the path is all that is needed.
  if (p.startsWith('http')) {
    try {
      return new URL(p).pathname;
    } catch {
      return p;
    }
  }
  return p;
};
