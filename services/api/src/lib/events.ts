import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

export const newId = () => crypto.randomUUID();

/** Permanent public user id, e.g. VP-829301 (never derived from database sequences). */
export function newPublicId(): string {
  const n = crypto.randomInt(100000, 999999);
  return `VP-${n}`;
}

export function randomDigits(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += crypto.randomInt(0, 10);
  return out;
}

export function randomCode(len = 6) {
  return randomDigits(len);
}

/** In-process presence: user id -> number of connected sockets. */
export const presence = new Map<string, number>();

export function isOnline(userId: string | null | undefined) {
  return !!userId && (presence.get(userId) ?? 0) > 0;
}

export function setOnline(userId: string, delta: number): boolean {
  const next = (presence.get(userId) ?? 0) + delta;
  if (next <= 0) presence.delete(userId);
  else presence.set(userId, next);
  return next > 0;
}

export function onlineUserIds(): string[] {
  return [...presence.keys()];
}

/**
 * Domain events -> realtime layer. REST modules never import socket.io directly;
 * they publish here and the socket gateway delivers to the right sockets.
 */
export const bus = new EventEmitter();
bus.setMaxListeners(100);

export type UserEvent =
  | { event: 'notification:new'; data: unknown }
  | { event: 'user:levelup'; data: unknown }
  | { event: 'user:wallet'; data: unknown }
  | { event: 'user:achievement'; data: unknown }
  | { event: 'user:update'; data: unknown }
  | { event: 'dm:new'; data: unknown }
  | { event: 'gift:received'; data: unknown }
  | { event: 'friend:request'; data: unknown }
  | { event: 'friend:accepted'; data: unknown }
  | { event: 'room:invite'; data: unknown }
  | { event: 'room:kicked'; data: unknown }
  | { event: 'room:seat:requested'; data: unknown }
  | { event: 'room:seat:approved'; data: unknown }
  | { event: 'room:seat:rejected'; data: unknown }
  | { event: 'room:seat:removed'; data: unknown }
  | { event: 'room:seat:muted'; data: unknown }
  | { event: 'presence'; data: unknown }
  | { event: 'game:challenge'; data: unknown }
  | { event: string; data: unknown };

export function emitToUser(userId: string, event: UserEvent['event'], data: unknown) {
  bus.emit('to-user', userId, { event, data });
}

export function emitToUsers(userIds: (string | null | undefined)[], event: UserEvent['event'], data: unknown) {
  for (const id of userIds) if (id) emitToUser(id, event, data);
}

export function sha256(s: string) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function hmac(secret: string, s: string) {
  return crypto.createHmac('sha256', secret).update(s).digest('hex');
}
