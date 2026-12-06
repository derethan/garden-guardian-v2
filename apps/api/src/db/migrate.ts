import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { getEnv } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<void> {
  const env = getEnv();
  const parsed = new URL(env.DATABASE_URL);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || !/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid database name in DATABASE_URL: "${dbName}"`);
  }

  // Ensure the target database exists before running Drizzle migrations
  const serverUrl = new URL(env.DATABASE_URL);
  serverUrl.pathname = '/';
  const bootstrapConn = await mysql.createConnection({ uri: serverUrl.toString() });
  try {
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await bootstrapConn.end();
  }

  const conn = await mysql.createConnection({
    uri: env.DATABASE_URL,
    multipleStatements: true,
    timezone: 'Z',
  });
  try {
    const db = drizzle(conn);
    const migrationsFolder = path.resolve(__dirname, '../../drizzle');
    await migrate(db, { migrationsFolder });
    console.log(`Migrations applied cleanly to "${dbName}".`);
  } finally {
    await conn.end();
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  runMigrations().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
