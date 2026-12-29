import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/auth';
import { API_BASE, API_ORIGIN } from '@/lib/api';
import { useEffect, useRef } from 'react';

let socket: Socket | null = null;
let wantConnection = false;

export function getSocket(): Socket | null {
  return socket;
}

/** Connect (or reconnect with a fresh token). Safe to call repeatedly. */
export function connectSocket() {
  const token = useAuthStore.getState().accessToken;
  if (!token) return;
  wantConnection = true;
  if (socket && (socket.connected || socket.active)) {
    socket.auth = { token };
    return;
  }
  if (!socket) {
    socket = io(API_ORIGIN || undefined, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 6000,
      auth: { token },
    });
    socket.on('connect', () => useAuthStore.setState({ socketConnected: true }));
    socket.on('disconnect', () => useAuthStore.setState({ socketConnected: false }));
    socket.on('connect_error', async (err) => {
      const msg = String(err?.message ?? '');
      if (msg.includes('unauthorized') || msg.includes('token')) {
        // Access token expired mid-session – refresh and retry once.
        const store = useAuthStore.getState();
        if (store.refreshToken) {
          try {
            const res = await fetch(`${API_BASE}/auth/refresh`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ refreshToken: store.refreshToken }),
            });
            if (res.ok) {
              const data = await res.json();
              store.setTokens(data.accessToken, data.refreshToken);
              if (socket) socket.auth = { token: data.accessToken };
              return;
            }
          } catch {
            /* fall through */
          }
          store.logoutLocal();
        }
      }
    });
  } else {
    socket.auth = { token };
  }
  socket.connect();
}

export function disconnectSocket() {
  wantConnection = false;
  socket?.disconnect();
}

export function emitAck<T = any>(event: string, payload?: unknown, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new Error('socket_disconnected'));
      return;
    }
    socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, response: T) => {
      if (err) reject(err);
      else resolve(response);
    });
  });
}

/** Subscribe to a realtime event. Handler is kept in a ref so re-renders never re-subscribe. */
export function useSocketEvent<T = any>(event: string, handler: (data: T) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return;
    const listener = (data: T) => ref.current(data);
    socket.on(event, listener);
    return () => {
      socket?.off(event, listener);
    };
  }, [event]);
}

export function useSocketConnected() {
  const connected = useAuthStore((s) => s.socketConnected);
  return connected;
}
