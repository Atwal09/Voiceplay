import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { createPool, shutdownDb } from '../db/embedded.js';
import { setPool, pool } from '../db/index.js';

if (config.databaseUrl) {
  console.error('reset only supports the embedded database. To reset an external database, drop and recreate it manually.');
  process.exit(1);
}
console.log('Stopping embedded PostgreSQL (if running) and deleting its data…');
const db = await createPool();
await shutdownDb(db);
fs.rmSync(config.embedded.dir, { recursive: true, force: true });
fs.rmSync(path.join(config.uploadsDir, 'avatars'), { recursive: true, force: true });
fs.rmSync(path.join(config.uploadsDir, 'covers'), { recursive: true, force: true });
fs.rmSync(path.join(config.uploadsDir, 'banners'), { recursive: true, force: true });
void setPool;
console.log('Done. Run `pnpm seed` (or start the API) to recreate the database.');
