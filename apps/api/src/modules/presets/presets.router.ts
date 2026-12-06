import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import {
  createFeedPresetSchema,
  updateFeedPresetSchema,
  type CreateFeedPresetInput,
  type FeedPreset,
  type UpdateFeedPresetInput,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import { feedPresets } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso, toNumberNullable } from '../../utils/errors.js';

export const presetsRouter = Router();

export function serializeFeedPreset(row: typeof feedPresets.$inferSelect): FeedPreset {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetPh: toNumberNullable(row.targetPh),
    targetEc: toNumberNullable(row.targetEc),
    targetPpm: row.targetPpm,
    isArchived: row.isArchived,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

presetsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const includeArchived = req.query.includeArchived === 'true';
    const db = getDb();

    const rows = await db
      .select()
      .from(feedPresets)
      .where(
        includeArchived
          ? eq(feedPresets.userId, userId)
          : and(eq(feedPresets.userId, userId), eq(feedPresets.isArchived, false)),
      )
      .orderBy(asc(feedPresets.name));

    res.json(rows.map(serializeFeedPreset));
  }),
);

presetsRouter.post(
  '/',
  validateBody(createFeedPresetSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreateFeedPresetInput;
    const db = getDb();
    const now = new Date();

    const row = {
      id: randomUUID(),
      userId,
      name: input.name,
      description: input.description ?? null,
      targetPh: input.targetPh != null ? input.targetPh.toFixed(2) : null,
      targetEc: input.targetEc != null ? input.targetEc.toFixed(2) : null,
      targetPpm: input.targetPpm ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(feedPresets).values(row);
    res.status(201).json(serializeFeedPreset(row));
  }),
);

presetsRouter.patch(
  '/:id',
  validateBody(updateFeedPresetSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateFeedPresetInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(feedPresets)
      .where(and(eq(feedPresets.id, id), eq(feedPresets.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Feed preset not found');
    }

    await db
      .update(feedPresets)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.targetPh !== undefined
          ? { targetPh: input.targetPh != null ? input.targetPh.toFixed(2) : null }
          : {}),
        ...(input.targetEc !== undefined
          ? { targetEc: input.targetEc != null ? input.targetEc.toFixed(2) : null }
          : {}),
        ...(input.targetPpm !== undefined ? { targetPpm: input.targetPpm } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(feedPresets.id, id), eq(feedPresets.userId, userId)));

    const refreshed = await db.select().from(feedPresets).where(eq(feedPresets.id, id)).limit(1);
    res.json(serializeFeedPreset(refreshed[0]!));
  }),
);

// Soft-archive so historical plant_events remain intact
presetsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select()
      .from(feedPresets)
      .where(and(eq(feedPresets.id, id), eq(feedPresets.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Feed preset not found');
    }

    await db
      .update(feedPresets)
      .set({ isArchived: true, updatedAt: new Date() })
      .where(and(eq(feedPresets.id, id), eq(feedPresets.userId, userId)));

    const refreshed = await db.select().from(feedPresets).where(eq(feedPresets.id, id)).limit(1);
    res.json(serializeFeedPreset(refreshed[0]!));
  }),
);
