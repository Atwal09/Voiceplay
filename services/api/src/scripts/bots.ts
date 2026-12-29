/**
 * Dev helper: logs the demo users in over real sockets so rooms have someone in them
 * while you test alone. Usage: `pnpm --filter @voiceplay/api bots` (API must be running).
 */
import { io, type Socket } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:4000';

const DEMO = ['layla', 'omar', 'zayn', 'sara', 'adam', 'nour', 'leo', 'mira'];
const PHRASES = [
  'Welcome everyone 🎉', 'Feel free to grab the mic!', 'Who wants to sing next?', 'This room has such good vibes ✨',
  'Say hi if you just joined 👋', 'Drop your favourite song in the chat', 'Loving this conversation', 'Invite your friends!',
  'Hello from the other side 🌍', 'Any gamers in here?', 'Great point!', 'I agree with that 😄', 'Let\'s keep it friendly everyone',
];

async function login(email: string) {
  const res = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'Demo1234!' }) });
  if (!res.ok) throw new Error(`login failed for ${email}: ${res.status}`);
  return (await res.json()) as { accessToken: string; user: { id: string; nickname: string } };
}

async function pickRoom(token: string, own: boolean) {
  const res = await fetch(`${API}/api/v1/rooms/${own ? 'mine' : ''}`, { headers: { authorization: `Bearer ${token}` } });
  const rooms = (await res.json()) as Array<{ id: string; name: string }>;
  if (!rooms.length) return null;
  return own ? rooms[0] : rooms[Math.floor(Math.random() * rooms.length)];
}

const sockets: Socket[] = [];
let token = '';
let userId = '';

async function run(key: string, index: number) {
  const auth = await login(`${key}@demo.voiceplay.app`);
  token = auth.accessToken;
  userId = auth.user.id;
  const room = await pickRoom(token, true);
  if (!room) return console.log(`[bots] ${key} has no room`);
  const extra = await pickRoom(token, false);

  const connect = () => {
    const socket = io(API, { auth: { token }, transports: ['websocket'] });
    sockets.push(socket);
    socket.on('connect_error', async (err) => {
      if (String(err.message).includes('unauthorized') || String(err.message).includes('token')) {
        const fresh = await login(`${key}@demo.voiceplay.app`);
        token = fresh.accessToken;
        socket.auth = { token };
        socket.connect();
      }
    });
    socket.on('room:seat:requested', (payload: { roomId: string; user: { nickname: string } | null }) => {
      // Demo owners are friendly: accept mic requests after a short pause.
      setTimeout(() => socket.emit('room:seat:approve', { roomId: payload.roomId, userId: payload.user?.nickname && (payload as { userId?: string }).userId }), 1500);
    });
    socket.on('connect', () => {
      socket.emit('room:join', { roomId: room.id }, (r: { ok: boolean; error?: string }) => {
        if (!r?.ok) return console.log(`[bots] ${key} could not join ${room.name}: ${r?.error}`);
        console.log(`[bots] ${key} joined "${room.name}"`);
        // Owners auto-take seat 0; other demo users take an extra seat in someone else's room as listeners.
        if (extra && index % 2 === 0 && socket.connected) {
          socket.emit('room:join', { roomId: extra.id }, (r2: { ok: boolean }) => {
            if (r2?.ok) {
              console.log(`[bots] ${key} is listening in "${extra.name}"`);
              setTimeout(() => socket.emit('room:seat:request', { roomId: extra.id }), 3000 + Math.random() * 4000);
            }
          });
        }
      });
      const chat = () => {
        if (!socket.connected) return;
        socket.emit('room:chat', { roomId: room.id, content: PHRASES[Math.floor(Math.random() * PHRASES.length)] });
        setTimeout(chat, 15_000 + Math.random() * 25_000);
      };
      setTimeout(chat, 4000 + Math.random() * 10_000);
    });
  };
  connect();
  void userId;
}

async function main() {
  for (let i = 0; i < DEMO.length; i++) {
    try {
      await run(DEMO[i], i);
    } catch (e) {
      console.error(`[bots] ${DEMO[i]} failed:`, (e as Error).message);
    }
  }
  console.log(`[bots] ${DEMO.length} demo users connected. Ctrl+C to stop.`);
}

main();

process.on('SIGINT', () => {
  for (const s of sockets) s.disconnect();
  process.exit(0);
});
