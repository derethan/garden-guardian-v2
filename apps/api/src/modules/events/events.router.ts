import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, eq, inArray } from 'drizzle-orm';
import {
  createPlantEventSchema,
  deriveStageMilestones,
  updatePlantEventSchema,
  zoneBatchEventInputSchema,
  type CreatePlantEventInput,
  type FeedPresetSnapshot,
  type OriginType,
  type PlantStage,
  type PlantStatus,
  type UpdatePlantEventInput,
  type ZoneBatchEventInput,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import { feedPresets, plantEvents, plantInstances, zones } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toDate, toIsoNullable, toNumberNullable } from '../../utils/errors.js';
import { serializePlantEvent } from '../plants/plants.router.js';

export const eventsRouter = Router();

function buildPresetSnapshot(row: typeof feedPresets.$inferSelect): FeedPresetSnapshot {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetPh: toNumberNullable(row.targetPh),
    targetEc: toNumberNullable(row.targetEc),
    targetPpm: row.targetPpm,
  };
}

eventsRouter.post(
  '/',
  validateBody(createPlantEventSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreatePlantEventInput;
    const db = getDb();

    const plantRows = await db
      .select()
      .from(plantInstances)
      .where(and(eq(plantInstances.id, input.plantInstanceId), eq(plantInstances.userId, userId)))
      .limit(1);
    const plant = plantRows[0];
    if (!plant) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    let feedPresetSnapshot: FeedPresetSnapshot | null = null;
    if (input.feedPresetId) {
      const presetRows = await db
        .select()
        .from(feedPresets)
        .where(and(eq(feedPresets.id, input.feedPresetId), eq(feedPresets.userId, userId)))
        .limit(1);
      if (!presetRows[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Feed preset not found');
      }
      feedPresetSnapshot = buildPresetSnapshot(presetRows[0]);
    }

    if (input.eventType === 'move_zone') {
      if (!input.toZoneId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'toZoneId is required for move_zone events');
      }
      const targetZone = await db
        .select()
        .from(zones)
        .where(and(eq(zones.id, input.toZoneId), eq(zones.userId, userId)))
        .limit(1);
      if (!targetZone[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Target zone not found');
      }
    }

    if (input.eventType === 'stage_change' && !input.toStage) {
      throw new AppError(400, 'VALIDATION_ERROR', 'toStage is required for stage_change events');
    }

    const occurredAt = input.occurredAt ? toDate(input.occurredAt) : new Date();
    const now = new Date();
    const eventId = randomUUID();

    await db.transaction(async (tx) => {
      await tx.insert(plantEvents).values({
        id: eventId,
        plantInstanceId: plant.id,
        userId,
        eventType: input.eventType,
        occurredAt,
        feedPresetId: input.feedPresetId ?? null,
        feedPresetSnapshot,
        fromZoneId: input.eventType === 'move_zone' ? plant.zoneId : null,
        toZoneId: input.eventType === 'move_zone' ? (input.toZoneId ?? null) : null,
        fromStage: input.eventType === 'stage_change' ? plant.stage : null,
        toStage: input.eventType === 'stage_change' ? (input.toStage ?? null) : null,
        notes: input.notes ?? null,
        createdAt: now,
      });

      if (input.eventType === 'move_zone' && input.toZoneId) {
        await tx
          .update(plantInstances)
          .set({ zoneId: input.toZoneId, updatedAt: now })
          .where(eq(plantInstances.id, plant.id));
      }

      if (input.eventType === 'stage_change' && input.toStage) {
        const milestones = deriveStageMilestones(
          {
            originType: plant.originType as OriginType,
            stage: plant.stage as PlantStage,
            status: plant.status as PlantStatus,
            rootedAt: toIsoNullable(plant.rootedAt),
            flippedAt: toIsoNullable(plant.flippedAt),
            harvestedAt: toIsoNullable(plant.harvestedAt),
          },
          input.toStage,
          occurredAt.toISOString(),
        );

        await tx
          .update(plantInstances)
          .set({
            stage: input.toStage,
            ...(milestones.status ? { status: milestones.status } : {}),
            ...(milestones.rootedAt ? { rootedAt: toDate(milestones.rootedAt) } : {}),
            ...(milestones.flippedAt ? { flippedAt: toDate(milestones.flippedAt) } : {}),
            ...(milestones.harvestedAt ? { harvestedAt: toDate(milestones.harvestedAt) } : {}),
            updatedAt: now,
          })
          .where(eq(plantInstances.id, plant.id));
      }
    });

    const created = await db
      .select()
      .from(plantEvents)
      .where(eq(plantEvents.id, eventId))
      .limit(1);
    res.status(201).json(serializePlantEvent(created[0]!));
  }),
);

eventsRouter.patch(
  '/:id',
  validateBody(updatePlantEventSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdatePlantEventInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(plantEvents)
      .where(and(eq(plantEvents.id, id), eq(plantEvents.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Event not found');
    }

    await db
      .update(plantEvents)
      .set({
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.occurredAt !== undefined ? { occurredAt: toDate(input.occurredAt) } : {}),
      })
      .where(and(eq(plantEvents.id, id), eq(plantEvents.userId, userId)));

    const refreshed = await db.select().from(plantEvents).where(eq(plantEvents.id, id)).limit(1);
    res.json(serializePlantEvent(refreshed[0]!));
  }),
);

eventsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select({ id: plantEvents.id })
      .from(plantEvents)
      .where(and(eq(plantEvents.id, id), eq(plantEvents.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Event not found');
    }

    await db
      .delete(plantEvents)
      .where(and(eq(plantEvents.id, id), eq(plantEvents.userId, userId)));
    res.status(204).end();
  }),
);

eventsRouter.post(
  '/zone-batch',
  validateBody(zoneBatchEventInputSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as ZoneBatchEventInput;
    const db = getDb();

    const zoneRows = await db
      .select()
      .from(zones)
      .where(and(eq(zones.id, input.zoneId), eq(zones.userId, userId)))
      .limit(1);
    if (!zoneRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Zone not found');
    }

    let feedPresetSnapshot: FeedPresetSnapshot | null = null;
    if (input.feedPresetId) {
      const presetRows = await db
        .select()
        .from(feedPresets)
        .where(and(eq(feedPresets.id, input.feedPresetId), eq(feedPresets.userId, userId)))
        .limit(1);
      if (!presetRows[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Feed preset not found');
      }
      feedPresetSnapshot = buildPresetSnapshot(presetRows[0]);
    }

    const uniquePlantIds = Array.from(new Set(input.plantInstanceIds));
    const validPlants = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(
        and(
          eq(plantInstances.userId, userId),
          eq(plantInstances.zoneId, input.zoneId),
          inArray(plantInstances.id, uniquePlantIds),
        ),
      );

    if (validPlants.length === 0) {
      throw new AppError(
        400,
        'NO_MATCHING_PLANTS',
        'None of the selected plants belong to this zone',
      );
    }

    const occurredAt = input.occurredAt ? toDate(input.occurredAt) : new Date();
    const now = new Date();
    const eventRows = validPlants.map((p) => ({
      id: randomUUID(),
      plantInstanceId: p.id,
      userId,
      eventType: input.eventType,
      occurredAt,
      feedPresetId: input.feedPresetId ?? null,
      feedPresetSnapshot,
      fromZoneId: null,
      toZoneId: null,
      fromStage: null,
      toStage: null,
      notes: input.notes ?? null,
      createdAt: now,
    }));

    await db.transaction(async (tx) => {
      await tx.insert(plantEvents).values(eventRows);
    });

    res.status(201).json(eventRows.map(serializePlantEvent));
  }),
);
