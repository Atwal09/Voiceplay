import http from 'node:http';
import fs from 'node:fs';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import { config } from './config.js';
import { createPool, shutdownDb } from './db/embedded.js';
import { setPool, runMigrations, pool, one } from './db/index.js';
import { ensureSettings } from './lib/settings.js';
import { ApiError, errorHandler, notFoundHandler } from './lib/http.js';
import { requireAuth } from './lib/auth.js';
import { generateZegoToken04 } from './lib/zego.js';
import { clearAchievementCache } from './lib/xp.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import roomRoutes from './routes/rooms.js';
import conversationRoutes from './routes/conversations.js';
import giftRoutes from './routes/gifts.js';
import walletRoutes from './routes/wallet.js';
import vipRoutes from './routes/vip.js';
import rewardRoutes from './routes/rewards.js';
import leaderboardRoutes from './routes/leaderboards.js';
import notificationRoutes from './routes/notifications.js';
import configRoutes, { clearConfigCache } from './routes/config.js';
import adminRoutes from './routes/admin.js';
import { createRealtime } from './realtime/index.js';

async function main() {
  const db = await createPool();
  setPool(db);
  await runMigrations(db);
  await ensureSettings();
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  fs.mkdirSync(`${config.uploadsDir}/avatars`, { recursive: true });
  fs.mkdirSync(`${config.uploadsDir}/covers`, { recursive: true });
  fs.mkdirSync(`${config.uploadsDir}/banners`, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use((req, _res, next) => {
    if (req.path.startsWith('/api/')) req.headers['x-request-start'] = req.headers['x-request-start'] ?? String(Date.now());
    next();
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('select 1');
      res.json({ ok: true, time: new Date().toISOString(), db: config.databaseUrl ? 'external' : 'embedded' });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/uploads', express.static(config.uploadsDir, { maxAge: '7d', fallthrough: false }));

  const api = express.Router();
  api.use('/auth', authRoutes);
  api.use('/users', userRoutes);
  api.use('/rooms', roomRoutes);
  api.use('/conversations', conversationRoutes);
  api.use('/gifts', giftRoutes);
  api.use('/wallet', walletRoutes);
  api.use('/vip', vipRoutes);
  api.use('/rewards', rewardRoutes);
  api.use('/leaderboards', leaderboardRoutes);
  api.use('/notifications', notificationRoutes);
  api.use('/config', configRoutes);
  api.use('/admin', adminRoutes);

  // Voice provider credentials. Mesh WebRTC needs only public STUN servers.
  api.post('/voice/token', requireAuth, async (req: Request, res: Response) => {
    const { roomId } = z.object({ roomId: z.string().uuid() }).parse(req.body ?? {});
    const useZego = config.zego.appId && config.zego.serverSecret;
    if (useZego) {
      return res.json({
        provider: 'zego',
        appId: config.zego.appId,
        token: generateZegoToken04(config.zego.appId, config.zego.serverSecret, req.user!.id, 3600),
        room: `vp_${roomId.replace(/-/g, '').slice(0, 16)}`,
      });
    }
    res.json({
      provider: 'mesh',
      iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
    });
  });

  app.use('/api/v1', api);
  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = http.createServer(app);
  const realtime = createRealtime(server);

  server.listen(config.port, () => {
    console.log(`\n  🎧 VoicePlay API ready  →  ${config.publicUrl}/api/v1`);
    console.log(`  🔌 realtime             →  ${config.publicUrl}/socket.io`);
    console.log(`  🗄  database             →  ${config.databaseUrl ? 'PostgreSQL (DATABASE_URL)' : `embedded PostgreSQL on :${config.embedded.port}`}\n`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\n[api] ${signal} received, shutting down…`);
    realtime.close();
    server.close();
    await shutdownDb(pool);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((e) => {
  console.error('[api] failed to start:', e);
  process.exit(1);
});

// Allow scripts to invalidate caches after seeding.
export const adminHooks = { clearAchievementCache, clearConfigCache, ApiError, one };
