import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { getEnv } from '../config/env.js';
import { closeDb, getDb } from './index.js';
import { spaces, users, zones } from './schema.js';
import { hashPassword } from '../utils/password.js';

const __filename = fileURLToPath(import.meta.url);

export async function seedAdminAccount(): Promise<{ userId: string; email: string; created: boolean }> {
  const env = getEnv();
  const db = getDb();
  const normalizedEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing[0]) {
    return { userId: existing[0].id, email: existing[0].email, created: false };
  }

  const now = new Date();
  const userId = randomUUID();
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);

  await db.insert(users).values({
    id: userId,
    email: normalizedEmail,
    passwordHash,
    displayName: 'Grower',
    createdAt: now,
    updatedAt: now,
  });

  // Seed default Indoor Grow space & standard zones if user has none
  const spaceId = randomUUID();
  await db.insert(spaces).values({
    id: spaceId,
    userId,
    name: 'Indoor Grow',
    description: 'Primary home grow space',
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  });

  const starterZones = ['Clone Dome', 'Veg Tent', 'Flower Tent', 'Dry Tent'];
  await db.insert(zones).values(
    starterZones.map((name) => ({
      id: randomUUID(),
      spaceId,
      userId,
      name,
      description: null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    })),
  );

  return { userId, email: normalizedEmail, created: true };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  seedAdminAccount()
    .then((result) => {
      console.log(
        result.created
          ? `Seeded admin account (${result.email}) with starter space and zones.`
          : `Admin account (${result.email}) already exists; skipping seed.`,
      );
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}
