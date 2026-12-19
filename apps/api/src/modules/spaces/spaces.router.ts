import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  createSpaceSchema,
  createZoneSchema,
  updateSpaceSchema,
  updateZoneSchema,
  type CreateSpaceInput,
  type CreateZoneInput,
  type Space,
  type UpdateSpaceInput,
  type UpdateZoneInput,
  type Zone,
  type ZoneWithStats,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import { plantEvents, plantInstances, spaces, zones } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso } from '../../utils/errors.js';

export const spacesRouter = Router();

function serializeSpace(row: typeof spaces.$inferSelect): Space {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isArchived: row.isArchived,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function serializeZone(row: typeof zones.$inferSelect): Zone {
  return {
    id: row.id,
    spaceId: row.spaceId,
    name: row.name,
    description: row.description,
    isArchived: row.isArchived,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

spacesRouter.get(
  '/spaces',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();
    const rows = await db
      .select()
      .from(spaces)
      .where(eq(spaces.userId, userId))
      .orderBy(asc(spaces.createdAt));
    res.json(rows.map(serializeSpace));
  }),
);

spacesRouter.post(
  '/spaces',
  validateBody(createSpaceSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreateSpaceInput;
    const db = getDb();
    const now = new Date();
    const row = {
      id: randomUUID(),
      userId,
      name: input.name,
      description: input.description ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(spaces).values(row);
    res.status(201).json(serializeSpace(row));
  }),
);

spacesRouter.patch(
  '/spaces/:id',
  validateBody(updateSpaceSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateSpaceInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(spaces)
      .where(and(eq(spaces.id, id), eq(spaces.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Space not found');
    }

    const updatedAt = new Date();
    await db
      .update(spaces)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
        updatedAt,
      })
      .where(and(eq(spaces.id, id), eq(spaces.userId, userId)));

    const refreshed = await db.select().from(spaces).where(eq(spaces.id, id)).limit(1);
    res.json(serializeSpace(refreshed[0]!));
  }),
);

spacesRouter.delete(
  '/spaces/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select()
      .from(spaces)
      .where(and(eq(spaces.id, id), eq(spaces.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Space not found');
    }

    const childZones = await db
      .select({ id: zones.id })
      .from(zones)
      .where(and(eq(zones.spaceId, id), eq(zones.userId, userId)))
      .limit(1);
    if (childZones[0]) {
      throw new AppError(
        409,
        'SPACE_HAS_ZONES',
        'Cannot delete a space that still has zones. Move or delete its zones first, or archive the space.',
      );
    }

    await db.delete(spaces).where(and(eq(spaces.id, id), eq(spaces.userId, userId)));
    res.status(204).end();
  }),
);

spacesRouter.get(
  '/zones',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const spaceId = typeof req.query.spaceId === 'string' ? req.query.spaceId : undefined;
    const db = getDb();

    const zoneRows = await db
      .select({
        zone: zones,
        spaceName: spaces.name,
      })
      .from(zones)
      .innerJoin(spaces, eq(zones.spaceId, spaces.id))
      .where(
        spaceId
          ? and(eq(zones.userId, userId), eq(zones.spaceId, spaceId))
          : eq(zones.userId, userId),
      )
      .orderBy(asc(zones.createdAt));

    if (zoneRows.length === 0) {
      res.json([]);
      return;
    }

    const zoneIds = zoneRows.map((z) => z.zone.id);
    const activePlants = await db
      .select({
        id: plantInstances.id,
        zoneId: plantInstances.zoneId,
      })
      .from(plantInstances)
      .where(
        and(
          eq(plantInstances.userId, userId),
          eq(plantInstances.status, 'active'),
          inArray(plantInstances.zoneId, zoneIds),
        ),
      );

    const plantZoneMap = new Map<string, string>();
    const countByZone = new Map<string, number>();
    for (const p of activePlants) {
      plantZoneMap.set(p.id, p.zoneId);
      countByZone.set(p.zoneId, (countByZone.get(p.zoneId) ?? 0) + 1);
    }

    const lastWaterByZone = new Map<string, Date>();
    const lastFedByZone = new Map<string, Date>();

    if (activePlants.length > 0) {
      const plantIds = activePlants.map((p) => p.id);
      const recentEvents = await db
        .select({
          plantInstanceId: plantEvents.plantInstanceId,
          eventType: plantEvents.eventType,
          occurredAt: plantEvents.occurredAt,
        })
        .from(plantEvents)
        .where(
          and(
            eq(plantEvents.userId, userId),
            inArray(plantEvents.plantInstanceId, plantIds),
            inArray(plantEvents.eventType, ['water', 'feed']),
          ),
        );

      for (const ev of recentEvents) {
        const zId = plantZoneMap.get(ev.plantInstanceId);
        if (!zId) continue;
        if (ev.eventType === 'water') {
          const prev = lastWaterByZone.get(zId);
          if (!prev || ev.occurredAt > prev) lastWaterByZone.set(zId, ev.occurredAt);
        } else if (ev.eventType === 'feed') {
          const prev = lastFedByZone.get(zId);
          if (!prev || ev.occurredAt > prev) lastFedByZone.set(zId, ev.occurredAt);
        }
      }
    }

    const result: ZoneWithStats[] = zoneRows.map(({ zone, spaceName }) => ({
      ...serializeZone(zone),
      spaceName,
      activePlantCount: countByZone.get(zone.id) ?? 0,
      lastWateredAt: lastWaterByZone.get(zone.id)?.toISOString() ?? null,
      lastFedAt: lastFedByZone.get(zone.id)?.toISOString() ?? null,
    }));

    res.json(result);
  }),
);

spacesRouter.post(
  '/zones',
  validateBody(createZoneSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreateZoneInput;
    const db = getDb();

    const spaceRows = await db
      .select()
      .from(spaces)
      .where(and(eq(spaces.id, input.spaceId), eq(spaces.userId, userId)))
      .limit(1);
    if (!spaceRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Parent space not found');
    }

    const now = new Date();
    const row = {
      id: randomUUID(),
      spaceId: input.spaceId,
      userId,
      name: input.name,
      description: input.description ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(zones).values(row);
    res.status(201).json(serializeZone(row));
  }),
);

spacesRouter.patch(
  '/zones/:id',
  validateBody(updateZoneSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateZoneInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(zones)
      .where(and(eq(zones.id, id), eq(zones.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Zone not found');
    }

    if (input.spaceId) {
      const targetSpace = await db
        .select()
        .from(spaces)
        .where(and(eq(spaces.id, input.spaceId), eq(spaces.userId, userId)))
        .limit(1);
      if (!targetSpace[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Target space not found');
      }
    }

    const updatedAt = new Date();
    await db
      .update(zones)
      .set({
        ...(input.spaceId !== undefined ? { spaceId: input.spaceId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
        updatedAt,
      })
      .where(and(eq(zones.id, id), eq(zones.userId, userId)));

    const refreshed = await db.select().from(zones).where(eq(zones.id, id)).limit(1);
    res.json(serializeZone(refreshed[0]!));
  }),
);

spacesRouter.delete(
  '/zones/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select()
      .from(zones)
      .where(and(eq(zones.id, id), eq(zones.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Zone not found');
    }

    const plantsInZone = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(and(eq(plantInstances.zoneId, id), eq(plantInstances.userId, userId)))
      .limit(1);
    if (plantsInZone[0]) {
      throw new AppError(
        409,
        'ZONE_HAS_PLANTS',
        'Cannot delete a zone that still contains plants. Move or remove those plants first, or archive the zone.',
      );
    }

    await db.delete(zones).where(and(eq(zones.id, id), eq(zones.userId, userId)));
    res.status(204).end();
  }),
);
