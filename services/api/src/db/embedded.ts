import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client, Pool, type PoolConfig } from 'pg';
import { config } from '../config.js';

let embedded: EmbeddedPostgres | null = null;

/**
 * A pool that survives the database going away. Without an 'error' listener, an idle client whose
 * connection drops (database restart, network blip, machine sleep) crashes the whole process;
 * with it, the pool just discards that client and the next query opens a fresh one.
 */
function createDbPool(options: PoolConfig): Pool {
  const pool = new Pool(options);
  pool.on('error', (err) => console.error('[db] idle connection lost:', err.message));
  return pool;
}

async function canConnect(port: number): Promise<boolean> {
  const client = new Client({
    host: '127.0.0.1',
    port,
    user: config.embedded.user,
    password: config.embedded.password,
    database: 'postgres',
    connectionTimeoutMillis: 2500,
  });
  try {
    await client.connect();
    await client.end();
    return true;
  } catch {
    return false;
  }
}

/** Remove a stale postmaster.pid left behind by an orphaned/killed cluster. */
function cleanStalePidFile(dir: string) {
  const pidFile = path.join(dir, 'postmaster.pid');
  if (!fs.existsSync(pidFile)) return;
  try {
    const pid = Number(fs.readFileSync(pidFile, 'utf8').split('\n')[0]);
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch {
      alive = false;
    }
    if (!alive) {
      fs.rmSync(pidFile, { force: true });
      console.log('[db] removed stale postmaster.pid');
    }
  } catch {
    /* ignore */
  }
}

async function startEmbedded(): Promise<void> {
  const { dir, port, user, password } = config.embedded;
  fs.mkdirSync(dir, { recursive: true });

  // An earlier run may have left a cluster running – reuse it instead of failing on the port.
  if (await canConnect(port)) {
    console.log(`[db] reusing embedded PostgreSQL already listening on 127.0.0.1:${port}`);
    return;
  }

  cleanStalePidFile(dir);
  const fresh = !fs.existsSync(path.join(dir, 'PG_VERSION'));
  embedded = new EmbeddedPostgres({
    databaseDir: dir,
    port,
    user,
    password,
    persistent: true,
    initdbFlags: ['-U', user, '--auth=trust', '-E', 'UTF8'],
    postgresFlags: ['-h', '127.0.0.1', '-p', String(port)],
    onLog: () => {},
    onError: (msg) => console.warn('[pg]', msg),
  });
  if (fresh) await embedded.initialise();
  await embedded.start();
  console.log(`[db] started embedded PostgreSQL on 127.0.0.1:${port} (data: ${dir})`);
}

export async function createPool(): Promise<Pool> {
  if (config.databaseUrl) {
    const pool = createDbPool({ connectionString: config.databaseUrl, max: 20 });
    await pool.query('select 1');
    console.log('[db] connected via DATABASE_URL');
    return pool;
  }

  await startEmbedded();
  const admin = createDbPool({
    host: '127.0.0.1',
    port: config.embedded.port,
    user: config.embedded.user,
    password: config.embedded.password,
    database: 'postgres',
    max: 2,
  });
  const exists = await admin.query('select 1 from pg_database where datname = $1', [config.embedded.database]);
  if (exists.rowCount === 0) {
    await admin.query(`create database "${config.embedded.database}"`);
    console.log('[db] created database', config.embedded.database);
  }
  await admin.end();

  return createDbPool({
    host: '127.0.0.1',
    port: config.embedded.port,
    user: config.embedded.user,
    password: config.embedded.password,
    database: config.embedded.database,
    max: 20,
  });
}

export async function shutdownDb(pool: Pool): Promise<void> {
  try {
    await pool.end();
  } catch {
    /* ignore */
  }
  if (embedded) {
    try {
      await embedded.stop();
    } catch {
      /* ignore */
    }
    embedded = null;
  }
}
