import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  adminCreateHouseholdSchema,
  adminCreateUserSchema,
  adminResetPasswordSchema,
  adminUpdateHouseholdSchema,
  adminUpdateUserSchema,
  type AdminCreateHouseholdInput,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateHouseholdInput,
  type AdminUpdateUserInput,
  type AdminUserSummary,
  type HouseholdSummary,
  type UserRole,
} from '@gg/shared';
import { getEnv } from '../../config/env.js';
import { getDb } from '../../db/index.js';
import {
  householdMembers,
  households,
  plantInstances,
  refreshTokens,
  spaces,
  users,
  zones,
} from '../../db/schema.js';
import { ensureUserHousehold } from '../../db/seed.js';
import { getActorUserId, requireAdmin } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso, toIsoNullable } from '../../utils/errors.js';
import { hashPassword } from '../../utils/password.js';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

async function listAdminUsersInternal(): Promise<AdminUserSummary[]> {
  const db = getDb();
  const [userRows, allPlants, allSpaces] = await Promise.all([
    db
      .select({
        user: users,
        householdId: households.id,
        householdName: households.name,
      })
      .from(users)
      .leftJoin(householdMembers, eq(householdMembers.userId, users.id))
      .leftJoin(households, eq(households.id, householdMembers.householdId))
      .orderBy(asc(users.createdAt)),
    db.select({ userId: plantInstances.userId }).from(plantInstances),
    db.select({ userId: spaces.userId }).from(spaces),
  ]);

  const plantCountByUser = new Map<string, number>();
  for (const p of allPlants) {
    plantCountByUser.set(p.userId, (plantCountByUser.get(p.userId) ?? 0) + 1);
  }
  const spaceCountByUser = new Map<string, number>();
  for (const s of allSpaces) {
    spaceCountByUser.set(s.userId, (spaceCountByUser.get(s.userId) ?? 0) + 1);
  }

  return userRows.map(({ user, householdId, householdName }) => ({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: (user.role === 'admin' ? 'admin' : 'user') as UserRole,
    isActive: user.isActive,
    householdId: householdId ?? null,
    householdName: householdName ?? null,
    lastLoginAt: toIsoNullable(user.lastLoginAt),
    createdAt: toIso(user.createdAt),
    plantCount: plantCountByUser.get(user.id) ?? 0,
    spaceCount: spaceCountByUser.get(user.id) ?? 0,
  }));
}

async function countActiveAdmins(): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.isActive, true)));
  return rows.length;
}

adminRouter.get(
  '/households',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const [allHouseholds, allMembers] = await Promise.all([
      db.select().from(households).orderBy(asc(households.createdAt)),
      db.select({ householdId: householdMembers.householdId }).from(householdMembers),
    ]);

    const countByHousehold = new Map<string, number>();
    for (const m of allMembers) {
      countByHousehold.set(m.householdId, (countByHousehold.get(m.householdId) ?? 0) + 1);
    }

    const result: HouseholdSummary[] = allHouseholds.map((h) => ({
      id: h.id,
      name: h.name,
      ownerUserId: h.ownerUserId,
      memberCount: countByHousehold.get(h.id) ?? 0,
    }));

    res.json(result);
  }),
);

adminRouter.post(
  '/households',
  validateBody(adminCreateHouseholdSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as AdminCreateHouseholdInput;
    const db = getDb();

    const [ownerRows, existingOwned] = await Promise.all([
      db.select({ id: users.id }).from(users).where(eq(users.id, input.ownerUserId)).limit(1),
      db
        .select({ id: households.id })
        .from(households)
        .where(eq(households.ownerUserId, input.ownerUserId))
        .limit(1),
    ]);

    if (!ownerRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Owner user not found');
    }
    if (existingOwned[0]) {
      throw new AppError(
        409,
        'OWNER_ALREADY_HAS_HOUSEHOLD',
        'This user already owns a household grow scope',
      );
    }

    const now = new Date();
    const householdId = randomUUID();

    await db.transaction(async (tx) => {
      await tx.insert(households).values({
        id: householdId,
        name: input.name,
        ownerUserId: input.ownerUserId,
        createdAt: now,
        updatedAt: now,
      });

      // Move the owner user into their newly created household as owner
      await tx.delete(householdMembers).where(eq(householdMembers.userId, input.ownerUserId));
      await tx.insert(householdMembers).values({
        id: randomUUID(),
        householdId,
        userId: input.ownerUserId,
        memberRole: 'owner',
        createdAt: now,
      });
    });

    const summary: HouseholdSummary = {
      id: householdId,
      name: input.name,
      ownerUserId: input.ownerUserId,
      memberCount: 1,
    };
    res.status(201).json(summary);
  }),
);

adminRouter.patch(
  '/households/:id',
  validateBody(adminUpdateHouseholdSchema),
  asyncHandler(async (req, res) => {
    const targetId = String(req.params.id);
    const input = req.body as AdminUpdateHouseholdInput;
    const db = getDb();

    const rows = await db
      .select()
      .from(households)
      .where(eq(households.id, targetId))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Household not found');
    }

    await db
      .update(households)
      .set({ name: input.name, updatedAt: new Date() })
      .where(eq(households.id, targetId));

    const members = await db
      .select({ id: householdMembers.id })
      .from(householdMembers)
      .where(eq(householdMembers.householdId, targetId));

    const summary: HouseholdSummary = {
      id: existing.id,
      name: input.name,
      ownerUserId: existing.ownerUserId,
      memberCount: members.length,
    };
    res.json(summary);
  }),
);

adminRouter.delete(
  '/households/:id',
  asyncHandler(async (req, res) => {
    const targetId = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select({ id: households.id })
      .from(households)
      .where(eq(households.id, targetId))
      .limit(1);
    if (!rows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Household not found');
    }

    const members = await db
      .select({ id: householdMembers.id })
      .from(householdMembers)
      .where(eq(householdMembers.householdId, targetId));
    if (members.length > 0) {
      throw new AppError(
        409,
        'HOUSEHOLD_HAS_MEMBERS',
        'Reassign or remove all members before deleting this household',
      );
    }

    await db.delete(households).where(eq(households.id, targetId));
    res.status(204).end();
  }),
);

adminRouter.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const list = await listAdminUsersInternal();
    res.json(list);
  }),
);

adminRouter.post(
  '/users',
  validateBody(adminCreateUserSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as AdminCreateUserInput;
    const db = getDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = new Date();
    const userId = randomUUID();
    const passwordHash = await hashPassword(input.password);

    if (input.householdId) {
      const targetHousehold = await db
        .select({ id: households.id })
        .from(households)
        .where(eq(households.id, input.householdId))
        .limit(1);
      if (!targetHousehold[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Target household not found');
      }
    }

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        email: normalizedEmail,
        passwordHash,
        displayName: input.displayName,
        role: input.role,
        isActive: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      });

      if (input.householdId) {
        await tx.insert(householdMembers).values({
          id: randomUUID(),
          householdId: input.householdId,
          userId,
          memberRole: 'member',
          createdAt: now,
        });
      } else {
        const householdId = randomUUID();
        await tx.insert(households).values({
          id: householdId,
          name: `${input.displayName}'s Grow`,
          ownerUserId: userId,
          createdAt: now,
          updatedAt: now,
        });
        await tx.insert(householdMembers).values({
          id: randomUUID(),
          householdId,
          userId,
          memberRole: 'owner',
          createdAt: now,
        });

        if (input.seedStarterZones) {
          const spaceId = randomUUID();
          await tx.insert(spaces).values({
            id: spaceId,
            userId,
            name: 'Indoor Grow',
            description: 'Starter grow space',
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          });
          await tx.insert(zones).values(
            ['Clone Dome', 'Veg Tent', 'Flower Tent', 'Dry Tent'].map((name) => ({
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
        }
      }
    });

    const all = await listAdminUsersInternal();
    const created = all.find((u) => u.id === userId);
    res.status(201).json(created);
  }),
);

adminRouter.patch(
  '/users/:id',
  validateBody(adminUpdateUserSchema),
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const targetId = String(req.params.id);
    const input = req.body as AdminUpdateUserInput;
    const db = getDb();

    const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    const target = rows[0];
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    if (targetId === actorId && input.isActive === false) {
      throw new AppError(400, 'SELF_LOCKOUT', 'You cannot disable your own account');
    }

    const demotingAdmin = target.role === 'admin' && input.role === 'user';
    const disablingAdmin = target.role === 'admin' && target.isActive && input.isActive === false;
    if (demotingAdmin || disablingAdmin) {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new AppError(
          409,
          'LAST_ADMIN_PROTECTED',
          'Cannot demote or disable the last active administrator',
        );
      }
    }

    const now = new Date();
    const nextEmail = input.email ? input.email.trim().toLowerCase() : undefined;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          ...(nextEmail !== undefined ? { email: nextEmail } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: now,
        })
        .where(eq(users.id, targetId));

      if (input.isActive === false) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(and(eq(refreshTokens.userId, targetId), isNull(refreshTokens.revokedAt)));
      }

      if (input.householdId !== undefined) {
        await tx.delete(householdMembers).where(eq(householdMembers.userId, targetId));
        if (input.householdId) {
          const targetHousehold = await tx
            .select()
            .from(households)
            .where(eq(households.id, input.householdId))
            .limit(1);
          if (!targetHousehold[0]) {
            throw new AppError(404, 'NOT_FOUND', 'Target household not found');
          }
          await tx.insert(householdMembers).values({
            id: randomUUID(),
            householdId: input.householdId,
            userId: targetId,
            memberRole: targetHousehold[0].ownerUserId === targetId ? 'owner' : 'member',
            createdAt: now,
          });
        }
      }
    });

    if (input.householdId === null) {
      await ensureUserHousehold(targetId, input.displayName ?? target.displayName);
    }

    const all = await listAdminUsersInternal();
    res.json(all.find((u) => u.id === targetId));
  }),
);

adminRouter.post(
  '/users/:id/reset-password',
  validateBody(adminResetPasswordSchema),
  asyncHandler(async (req, res) => {
    const targetId = String(req.params.id);
    const { newPassword } = req.body as AdminResetPasswordInput;
    const db = getDb();

    const rows = await db.select({ id: users.id }).from(users).where(eq(users.id, targetId)).limit(1);
    if (!rows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(users.id, targetId));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, targetId), isNull(refreshTokens.revokedAt)));
    });

    res.status(204).end();
  }),
);

adminRouter.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const targetId = String(req.params.id);
    const db = getDb();

    if (targetId === actorId) {
      throw new AppError(400, 'SELF_LOCKOUT', 'You cannot delete your own account');
    }

    const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    const target = rows[0];
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    if (target.role === 'admin' && target.isActive) {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new AppError(
          409,
          'LAST_ADMIN_PROTECTED',
          'Cannot delete the last active administrator',
        );
      }
    }

    await db.transaction(async (tx) => {
      // Respect ON DELETE RESTRICT on plant_instances lineage/phenotype/zone FKs
      await tx
        .update(plantInstances)
        .set({ parentInstanceId: null })
        .where(eq(plantInstances.userId, targetId));
      await tx.delete(plantInstances).where(eq(plantInstances.userId, targetId));
      await tx.delete(users).where(eq(users.id, targetId));
    });

    // Clean up user photo directory on disk
    const userUploadDir = path.resolve(process.cwd(), getEnv().UPLOAD_DIR, targetId);
    await rm(userUploadDir, { recursive: true, force: true }).catch(() => {});

    res.status(204).end();
  }),
);
