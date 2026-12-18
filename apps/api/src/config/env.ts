import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  SERVE_WEB_DIST: z.enum(['true', 'false']).default('false'),
  COOKIE_SECURE: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  PUBLIC_APP_URL: z.string().url().default('https://gg.home.example'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@gg.home.example'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('GardenGuardianDev2026!'),
  UPLOAD_DIR: z.string().default('./uploads'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}

export function shouldUseSecureCookies(): boolean {
  const env = getEnv();
  if (env.COOKIE_SECURE !== undefined) {
    return env.COOKIE_SECURE === 'true';
  }
  return env.NODE_ENV === 'production' && env.PUBLIC_APP_URL.startsWith('https://');
}
