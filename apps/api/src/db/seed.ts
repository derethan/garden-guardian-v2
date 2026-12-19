import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { asc, eq } from 'drizzle-orm';
import { getEnv } from '../config/env.js';
import { closeDb, getDb } from './index.js';
import { householdMembers, households, spaces, users, zones } from './schema.js';
import { hashPassword } from '../utils/password.js';

const __filename = fileURLToPath(import.meta.url);

export async function ensureUserHousehold(userId: string, displayName: string): Promise<string> {
  const db = getDb();
  const existing = await db
    .select()
    .from(households)
    .where(eq(households.ownerUserId, userId))
    .limit(1);

  if (existing[0]) {
    const member = await db
      .select()
      .from(householdMembers)
      .where(eq(householdMembers.userId, userId))
      .limit(1);
    if (!member[0]) {
      await db.insert(householdMembers).values({
        id: randomUUID(),
        householdId: existing[0].id,
        userId,
        memberRole: 'owner',
        createdAt: new Date(),
      });
    }
    return existing[0].id;
  }

  const now = new Date();
  const householdId = randomUUID();
  await db.insert(households).values({
    id: householdId,
    name: `${displayName}'s Grow`,
    ownerUserId: userId,
    createdAt: now,
    updatedAt: now,
  });

  const existingMember = await db
    .select()
    .from(householdMembers)
    .where(eq(householdMembers.userId, userId))
    .limit(1);
  if (!existingMember[0]) {
    await db.insert(householdMembers).values({
      id: randomUUID(),
      householdId,
      userId,
      memberRole: 'owner',
      createdAt: now,
    });
  }

  return householdId;
}

export async function seedAdminAccount(): Promise<{
  userId: string;
  email: string;
  created: boolean;
}> {
  const env = getEnv();
  const db = getDb();
  const normalizedEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();

  // Promote existing admin@gg.ca or SEED_ADMIN_EMAIL (or earliest user if no admin exists yet)
  const existingAdmins = await db
    .select()
    .from(users)
    .where(eq(users.role, 'admin'))
    .limit(1);

  const bySeedEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const byCustomAdminEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, 'admin@gg.ca'))
    .limit(1);

  const targetExisting = bySeedEmail[0] ?? byCustomAdminEmail[0];

  if (targetExisting) {
    if (targetExisting.role !== 'admin') {
      await db
        .update(users)
        .set({ role: 'admin', isActive: true, updatedAt: new Date() })
        .where(eq(users.id, targetExisting.id));
    }
    await ensureUserHousehold(targetExisting.id, targetExisting.displayName);
    return { userId: targetExisting.id, email: targetExisting.email, created: false };
  }

  // If no admin exists yet but another user exists, promote the earliest user to admin
  if (!existingAdmins[0]) {
    const earliest = await db.select().from(users).orderBy(asc(users.createdAt)).limit(1);
    if (earliest[0]) {
      await db
        .update(users)
        .set({ role: 'admin', isActive: true, updatedAt: new Date() })
        .where(eq(users.id, earliest[0].id));
      await ensureUserHousehold(earliest[0].id, earliest[0].displayName);
      return { userId: earliest[0].id, email: earliest[0].email, created: false };
    }
  }

  const now = new Date();
  const userId = randomUUID();
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);

  await db.insert(users).values({
    id: userId,
    email: normalizedEmail,
    passwordHash,
    displayName: 'Grower',
    role: 'admin',
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  });

  await ensureUserHousehold(userId, 'Grower');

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
          ? `Seeded admin account (${result.email}) with starter household, space, and zones.`
          : `Verified admin account (${result.email}) and household.`,
      );
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}
