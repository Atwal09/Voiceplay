import fs from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config.js';

export let pool: Pool;

export function setPool(p: Pool) {
  pool = p;
}

export class Tx {
  constructor(public readonly client: PoolClient) {}
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) {
    return this.client.query<T>(text, params as never);
  }
  async one<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<T | null> {
    const res = await this.client.query<T>(text, params as never);
    return res.rows[0] ?? null;
  }
  async many<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<T[]> {
    const res = await this.client.query<T>(text, params as never);
    return res.rows;
  }
}

export function query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
  return pool.query<T>(text, params as never);
}

export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<T | null> {
  const res = await pool.query<T>(text, params as never);
  return res.rows[0] ?? null;
}

export async function many<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<T[]> {
  const res = await pool.query<T>(text, params as never);
  return res.rows;
}

export async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await fn(new Tx(client));
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/* ------------------------------------------------------------------ */
/* Migrations                                                          */
/* ------------------------------------------------------------------ */

export async function runMigrations(p: Pool = pool): Promise<string[]> {
  await p.query(`create table if not exists schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  )`);
  const applied = new Set((await p.query<{ version: string }>('select version from schema_migrations')).rows.map((r) => r.version));
  const files = fs.readdirSync(config.migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(config.migrationsDir, file), 'utf8');
    const client = await p.connect();
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (version) values ($1)', [file]);
      await client.query('commit');
      ran.push(file);
      console.log(`[db] applied migration ${file}`);
    } catch (e) {
      await client.query('rollback').catch(() => {});
      throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    } finally {
      client.release();
    }
  }
  return ran;
}
