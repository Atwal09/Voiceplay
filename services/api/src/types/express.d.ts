import type { AuthUser } from '../lib/auth.js';

declare module 'express' {
  interface Request {
    user?: AuthUser;
    sessionId?: string;
  }
}

export {};
