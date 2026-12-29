import { createPool, shutdownDb } from '../db/embedded.js';
import { setPool, runMigrations, pool } from '../db/index.js';

const db = await createPool();
setPool(db);
const ran = await runMigrations(db);
console.log(ran.length ? `[db] applied ${ran.length} migration(s): ${ran.join(', ')}` : '[db] schema is up to date');
await shutdownDb(pool);
