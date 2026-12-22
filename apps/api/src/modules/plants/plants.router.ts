import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import {
  buildLineageTree,
  cleanGeneticProfile,
  createPlantSchema,
  deriveStageMilestones,
  plantFilterSchema,
  takeClonesInputSchema,
  updatePlantSchema,
  upsertPhenoEvaluationSchema,
  type CreatePlantInput,
  type EventType,
  type OriginType,
  type PlantEvent,
  type PlantStage,
  type PlantStatus,
  type TakeClonesInput,
  type TakeClonesResult,
  type UpdatePlantInput,
  type UpsertPhenoEvaluationInput,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import {
  phenoEvaluations,
  phenotypes,
  plantEvents,
  plantInstances,
  plantPhotos,
  qrTags,
  tagAssignments,
  zones,
} from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toDate, toDateNullable, toIso, toIsoNullable } from '../../utils/errors.js';
import { serializeEvaluation, serializePhoto } from '../genetics/genetics.router.js';
import { fetchPlantSummaries, fetchPlantSummaryById } from './plantSummary.js';

export const plantsRouter = Router();

export function serializePlantEvent(row: typeof plantEvents.$inferSelect): PlantEvent {
  return {
    id: row.id,
    plantInstanceId: row.plantInstanceId,
    eventType: row.eventType as EventType,
    occurredAt: toIso(row.occurredAt),
    feedPresetId: row.feedPresetId,
    feedPresetSnapshot: row.feedPresetSnapshot ?? null,
    fromZoneId: row.fromZoneId,
    toZoneId: row.toZoneId,
    fromStage: (row.fromStage as PlantStage | null) ?? null,
    toStage: (row.toStage as PlantStage | null) ?? null,
    notes: row.notes,
    createdAt: toIso(row.createdAt),
  };
}

plantsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const parsed = plantFilterSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid plant filter', parsed.error.flatten());
    }
    const db = getDb();
    const list = await fetchPlantSummaries(db, userId, parsed.data);
    res.json(list);
  }),
);

plantsRouter.post(
  '/',
  validateBody(createPlantSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreatePlantInput;
    const db = getDb();

    const [phenoRows, zoneRows] = await Promise.all([
      db
        .select()
        .from(phenotypes)
        .where(and(eq(phenotypes.id, input.phenotypeId), eq(phenotypes.userId, userId)))
        .limit(1),
      db
        .select()
        .from(zones)
        .where(and(eq(zones.id, input.zoneId), eq(zones.userId, userId)))
        .limit(1),
    ]);

    if (!phenoRows[0]) throw new AppError(404, 'NOT_FOUND', 'Phenotype not found');
    if (!zoneRows[0]) throw new AppError(404, 'NOT_FOUND', 'Zone not found');

    let generation = input.generation ?? 0;
    if (input.parentInstanceId) {
      const parentRows = await db
        .select()
        .from(plantInstances)
        .where(
          and(eq(plantInstances.id, input.parentInstanceId), eq(plantInstances.userId, userId)),
        )
        .limit(1);
      if (!parentRows[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Parent plant not found');
      }
      if (input.generation === undefined) {
        generation = parentRows[0].generation + 1;
      }
    }

    const now = new Date();
    const plantId = randomUUID();

    await db.transaction(async (tx) => {
      await tx.insert(plantInstances).values({
        id: plantId,
        phenotypeId: input.phenotypeId,
        zoneId: input.zoneId,
        runId: input.runId ?? null,
        parentInstanceId: input.parentInstanceId ?? null,
        userId,
        displayName: input.displayName,
        originType: input.originType,
        generation,
        sex: input.sex,
        role: input.role,
        stage: input.stage,
        status: input.status,
        notes: input.notes ?? null,
        geneticProfile: cleanGeneticProfile(input.geneticProfile),
        startedAt: input.startedAt ? toDate(input.startedAt) : now,
        rootedAt: toDateNullable(input.rootedAt),
        flippedAt: toDateNullable(input.flippedAt),
        harvestedAt: toDateNullable(input.harvestedAt),
        endedAt: null,
        createdAt: now,
        updatedAt: now,
      });

      if (input.tagCode) {
        const tagRows = await tx
          .select()
          .from(qrTags)
          .where(and(eq(qrTags.userId, userId), eq(qrTags.tagCode, input.tagCode)))
          .limit(1);

        let tagId = tagRows[0]?.id;
        if (!tagId) {
          tagId = randomUUID();
          await tx.insert(qrTags).values({
            id: tagId,
            userId,
            tagCode: input.tagCode,
            label: null,
            createdAt: now,
          });
        } else {
          const active = await tx
            .select()
            .from(tagAssignments)
            .where(and(eq(tagAssignments.tagId, tagId), isNull(tagAssignments.unassignedAt)))
            .limit(1);
          if (active[0]) {
            throw new AppError(
              409,
              'TAG_ALREADY_ASSIGNED',
              `QR tag ${input.tagCode} is already assigned to another plant`,
            );
          }
        }

        await tx.insert(tagAssignments).values({
          id: randomUUID(),
          tagId,
          plantInstanceId: plantId,
          assignedAt: now,
          unassignedAt: null,
        });
      }
    });

    const summary = await fetchPlantSummaryById(db, userId, plantId);
    res.status(201).json(summary);
  }),
);

plantsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();
    const summary = await fetchPlantSummaryById(db, userId, id);
    if (!summary) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }
    res.json(summary);
  }),
);

plantsRouter.patch(
  '/:id',
  validateBody(updatePlantSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdatePlantInput;
    const db = getDb();

    const existingRows = await db
      .select()
      .from(plantInstances)
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    if (input.phenotypeId !== undefined && input.phenotypeId !== existing.phenotypeId) {
      const targetPheno = await db
        .select({ id: phenotypes.id })
        .from(phenotypes)
        .where(and(eq(phenotypes.id, input.phenotypeId), eq(phenotypes.userId, userId)))
        .limit(1);
      if (!targetPheno[0]) {
        throw new AppError(404, 'NOT_FOUND', 'Phenotype not found');
      }
    }

    const now = new Date();
    const milestoneUpdates =
      input.stage && input.stage !== existing.stage
        ? deriveStageMilestones(
            {
              originType: existing.originType as OriginType,
              stage: existing.stage as PlantStage,
              status: existing.status as PlantStatus,
              rootedAt: toIsoNullable(existing.rootedAt),
              flippedAt: toIsoNullable(existing.flippedAt),
              harvestedAt: toIsoNullable(existing.harvestedAt),
            },
            input.stage,
            now.toISOString(),
          )
        : {};

    const nextStatus = input.status ?? milestoneUpdates.status ?? (existing.status as PlantStatus);
    const endedAt =
      input.endedAt !== undefined
        ? toDateNullable(input.endedAt)
        : (nextStatus === 'culled' || nextStatus === 'archived') && !existing.endedAt
          ? now
          : existing.endedAt;

    await db
      .update(plantInstances)
      .set({
        ...(input.phenotypeId !== undefined ? { phenotypeId: input.phenotypeId } : {}),
        ...(input.zoneId !== undefined ? { zoneId: input.zoneId } : {}),
        ...(input.runId !== undefined ? { runId: input.runId } : {}),
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.sex !== undefined ? { sex: input.sex } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.stage !== undefined ? { stage: input.stage } : {}),
        status: nextStatus,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.geneticProfile !== undefined
          ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
          : {}),
        ...(input.startedAt !== undefined ? { startedAt: toDate(input.startedAt) } : {}),
        rootedAt:
          input.rootedAt !== undefined
            ? toDateNullable(input.rootedAt)
            : milestoneUpdates.rootedAt
              ? toDate(milestoneUpdates.rootedAt)
              : existing.rootedAt,
        flippedAt:
          input.flippedAt !== undefined
            ? toDateNullable(input.flippedAt)
            : milestoneUpdates.flippedAt
              ? toDate(milestoneUpdates.flippedAt)
              : existing.flippedAt,
        harvestedAt:
          input.harvestedAt !== undefined
            ? toDateNullable(input.harvestedAt)
            : milestoneUpdates.harvestedAt
              ? toDate(milestoneUpdates.harvestedAt)
              : existing.harvestedAt,
        endedAt,
        updatedAt: now,
      })
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)));

    const summary = await fetchPlantSummaryById(db, userId, id);
    res.json(summary);
  }),
);

plantsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select()
      .from(plantInstances)
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    const children = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(eq(plantInstances.parentInstanceId, id))
      .limit(1);
    if (children[0]) {
      throw new AppError(
        409,
        'LINEAGE_PROTECTED',
        'Cannot delete a parent plant that has descendant clones. Mark it as culled or archived instead.',
      );
    }

    await db
      .delete(plantInstances)
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)));
    res.status(204).end();
  }),
);

plantsRouter.post(
  '/:id/clones',
  validateBody(takeClonesInputSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const parentId = String(req.params.id);
    const input = req.body as TakeClonesInput;
    const db = getDb();

    const [parentRows, targetZoneRows] = await Promise.all([
      db
        .select()
        .from(plantInstances)
        .where(and(eq(plantInstances.id, parentId), eq(plantInstances.userId, userId)))
        .limit(1),
      db
        .select()
        .from(zones)
        .where(and(eq(zones.id, input.zoneId), eq(zones.userId, userId)))
        .limit(1),
    ]);

    const parent = parentRows[0];
    if (!parent) throw new AppError(404, 'NOT_FOUND', 'Mother/parent plant not found');
    if (!targetZoneRows[0]) throw new AppError(404, 'NOT_FOUND', 'Target zone not found');

    const occurredAt = input.occurredAt ? toDate(input.occurredAt) : new Date();
    const now = new Date();
    const childGeneration = parent.generation + 1;
    const baseName = input.namePrefix ?? `${parent.displayName} Clone`;
    const cloneIds: string[] = [];
    const parentEventId = randomUUID();

    await db.transaction(async (tx) => {
      const cloneValues = Array.from({ length: input.count }, (_, idx) => {
        const cloneId = randomUUID();
        cloneIds.push(cloneId);
        return {
          id: cloneId,
          phenotypeId: parent.phenotypeId,
          zoneId: input.zoneId,
          runId: input.runId !== undefined ? input.runId : parent.runId,
          parentInstanceId: parent.id,
          userId,
          displayName: input.count === 1 ? baseName : `${baseName} #${idx + 1}`,
          originType: 'clone',
          generation: childGeneration,
          sex: parent.sex,
          role: input.role,
          stage: 'clone',
          status: 'active',
          notes: input.notes ?? null,
          startedAt: occurredAt,
          rootedAt: null,
          flippedAt: null,
          harvestedAt: null,
          endedAt: null,
          createdAt: now,
          updatedAt: now,
        };
      });

      await tx.insert(plantInstances).values(cloneValues);

      await tx.insert(plantEvents).values({
        id: parentEventId,
        plantInstanceId: parent.id,
        userId,
        eventType: 'clone_taken',
        occurredAt,
        feedPresetId: null,
        feedPresetSnapshot: null,
        fromZoneId: null,
        toZoneId: input.zoneId,
        fromStage: null,
        toStage: null,
        notes:
          input.notes ??
          `Took ${input.count} clone${input.count === 1 ? '' : 's'} (Gen ${childGeneration})`,
        createdAt: now,
      });
    });

    const [eventRows, cloneSummaries] = await Promise.all([
      db.select().from(plantEvents).where(eq(plantEvents.id, parentEventId)).limit(1),
      fetchPlantSummaries(db, userId, {}, cloneIds),
    ]);

    // Preserve creation order
    const summaryById = new Map(cloneSummaries.map((c) => [c.id, c]));
    const orderedClones = cloneIds
      .map((cid) => summaryById.get(cid))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const result: TakeClonesResult = {
      parentEvent: serializePlantEvent(eventRows[0]!),
      clones: orderedClones,
    };
    res.status(201).json(result);
  }),
);

plantsRouter.get(
  '/:id/lineage',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const plantRows = await db
      .select({ phenotypeId: plantInstances.phenotypeId })
      .from(plantInstances)
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)))
      .limit(1);
    if (!plantRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    const familyPlants = await fetchPlantSummaries(db, userId, {
      phenotypeId: plantRows[0].phenotypeId,
    });
    res.json(buildLineageTree(familyPlants));
  }),
);

plantsRouter.get(
  '/:id/events',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select()
      .from(plantEvents)
      .where(and(eq(plantEvents.plantInstanceId, id), eq(plantEvents.userId, userId)))
      .orderBy(desc(plantEvents.occurredAt), desc(plantEvents.createdAt));

    res.json(rows.map(serializePlantEvent));
  }),
);

plantsRouter.get(
  '/:id/evaluation',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select()
      .from(phenoEvaluations)
      .where(and(eq(phenoEvaluations.plantInstanceId, id), eq(phenoEvaluations.userId, userId)))
      .limit(1);

    res.json(rows[0] ? serializeEvaluation(rows[0]) : null);
  }),
);

plantsRouter.put(
  '/:id/evaluation',
  validateBody(upsertPhenoEvaluationSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpsertPhenoEvaluationInput;
    const db = getDb();

    const plantRows = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(and(eq(plantInstances.id, id), eq(plantInstances.userId, userId)))
      .limit(1);
    if (!plantRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    const existingRows = await db
      .select()
      .from(phenoEvaluations)
      .where(and(eq(phenoEvaluations.plantInstanceId, id), eq(phenoEvaluations.userId, userId)))
      .limit(1);

    const now = new Date();
    if (!existingRows[0]) {
      const evalId = randomUUID();
      await db.insert(phenoEvaluations).values({
        id: evalId,
        plantInstanceId: id,
        userId,
        rootingSpeed: input.rootingSpeed ?? null,
        vigor: input.vigor ?? null,
        structureStretch: input.structureStretch ?? null,
        pestMoldResistance: input.pestMoldResistance ?? null,
        dryYieldGrams:
          input.dryYieldGrams != null ? input.dryYieldGrams.toFixed(2) : null,
        trichomesBagAppeal: input.trichomesBagAppeal ?? null,
        aromaScore: input.aromaScore ?? null,
        aromaTags: input.aromaTags ?? [],
        smokeEffect: input.smokeEffect ?? null,
        notes: input.notes ?? null,
        evaluatedAt: now,
        updatedAt: now,
      });

      const created = await db
        .select()
        .from(phenoEvaluations)
        .where(eq(phenoEvaluations.id, evalId))
        .limit(1);
      res.status(201).json(serializeEvaluation(created[0]!));
      return;
    }

    const existing = existingRows[0];
    await db
      .update(phenoEvaluations)
      .set({
        ...(input.rootingSpeed !== undefined ? { rootingSpeed: input.rootingSpeed } : {}),
        ...(input.vigor !== undefined ? { vigor: input.vigor } : {}),
        ...(input.structureStretch !== undefined
          ? { structureStretch: input.structureStretch }
          : {}),
        ...(input.pestMoldResistance !== undefined
          ? { pestMoldResistance: input.pestMoldResistance }
          : {}),
        ...(input.dryYieldGrams !== undefined
          ? {
              dryYieldGrams:
                input.dryYieldGrams != null ? input.dryYieldGrams.toFixed(2) : null,
            }
          : {}),
        ...(input.trichomesBagAppeal !== undefined
          ? { trichomesBagAppeal: input.trichomesBagAppeal }
          : {}),
        ...(input.aromaScore !== undefined ? { aromaScore: input.aromaScore } : {}),
        ...(input.aromaTags !== undefined ? { aromaTags: input.aromaTags } : {}),
        ...(input.smokeEffect !== undefined ? { smokeEffect: input.smokeEffect } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: now,
      })
      .where(eq(phenoEvaluations.id, existing.id));

    const updated = await db
      .select()
      .from(phenoEvaluations)
      .where(eq(phenoEvaluations.id, existing.id))
      .limit(1);
    res.json(serializeEvaluation(updated[0]!));
  }),
);

plantsRouter.delete(
  '/:id/evaluation',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    await db
      .delete(phenoEvaluations)
      .where(and(eq(phenoEvaluations.plantInstanceId, id), eq(phenoEvaluations.userId, userId)));
    res.status(204).end();
  }),
);

plantsRouter.get(
  '/:id/photos',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select()
      .from(plantPhotos)
      .where(and(eq(plantPhotos.plantInstanceId, id), eq(plantPhotos.userId, userId)))
      .orderBy(desc(plantPhotos.capturedAt));

    res.json(rows.map(serializePhoto));
  }),
);
