import mysql from 'mysql2/promise';
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import { getEnv } from '../config/env.js';
import * as schema from './schema.js';

export type AppDb = MySql2Database<typeof schema>;

let pool: mysql.Pool | null = null;
let dbInstance: AppDb | null = null;

export function getPool(): mysql.Pool {
  if (!pool) {
    const env = getEnv();
    pool = mysql.createPool({
      uri: env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      timezone: 'Z',
    });
  }
  return pool;
}

export function getDb(): AppDb {
  if (!dbInstance) {
    dbInstance = drizzle(getPool(), { schema, mode: 'default' });
  }
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    dbInstance = null;
  }
}

export { schema };
