import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import {
  createGrowRunSchema,
  updateGrowRunSchema,
  type CreateGrowRunInput,
  type GrowRun,
  type RunStatus,
  type UpdateGrowRunInput,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import { growRuns } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toDate, toDateNullable, toIso, toIsoNullable } from '../../utils/errors.js';

export const runsRouter = Router();

function serializeRun(row: typeof growRuns.$inferSelect): GrowRun {
  return {
    id: row.id,
    name: row.name,
    status: row.status as RunStatus,
    startedAt: toIso(row.startedAt),
    endedAt: toIsoNullable(row.endedAt),
    notes: row.notes,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

runsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();
    const rows = await db
      .select()
      .from(growRuns)
      .where(eq(growRuns.userId, userId))
      .orderBy(desc(growRuns.startedAt));
    res.json(rows.map(serializeRun));
  }),
);

runsRouter.post(
  '/',
  validateBody(createGrowRunSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreateGrowRunInput;
    const db = getDb();
    const now = new Date();
    const row = {
      id: randomUUID(),
      userId,
      name: input.name,
      status: input.status,
      startedAt: input.startedAt ? toDate(input.startedAt) : now,
      endedAt: toDateNullable(input.endedAt),
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(growRuns).values(row);
    res.status(201).json(serializeRun(row));
  }),
);

runsRouter.patch(
  '/:id',
  validateBody(updateGrowRunSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateGrowRunInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(growRuns)
      .where(and(eq(growRuns.id, id), eq(growRuns.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Grow run not found');
    }

    await db
      .update(growRuns)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.startedAt !== undefined ? { startedAt: toDate(input.startedAt) } : {}),
        ...(input.endedAt !== undefined ? { endedAt: toDateNullable(input.endedAt) } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(growRuns.id, id), eq(growRuns.userId, userId)));

    const refreshed = await db.select().from(growRuns).where(eq(growRuns.id, id)).limit(1);
    res.json(serializeRun(refreshed[0]!));
  }),
);

runsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select({ id: growRuns.id })
      .from(growRuns)
      .where(and(eq(growRuns.id, id), eq(growRuns.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Grow run not found');
    }

    await db.delete(growRuns).where(and(eq(growRuns.id, id), eq(growRuns.userId, userId)));
    res.status(204).end();
  }),
);
