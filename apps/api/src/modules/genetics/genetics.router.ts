import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  batchCreatePhenotypesSchema,
  cleanGeneticProfile,
  computePhenotypeRollup,
  createCultivarSchema,
  createPhenotypeSchema,
  formatPhenoCode,
  normalizePhenoVerdict,
  phenotypeComparisonFilterSchema,
  updateCultivarSchema,
  updatePhenotypeSchema,
  type BatchCreatePhenotypesInput,
  type CreateCultivarInput,
  type CreatePhenotypeInput,
  type Cultivar,
  type OriginType,
  type PhenoEvaluation,
  type PhenoVerdict,
  type Phenotype,
  type PhenotypeComparisonFilter,
  type PlantInstance,
  type PlantPhoto,
  type PlantRole,
  type PlantSex,
  type PlantStage,
  type PlantStatus,
  type UpdateCultivarInput,
  type UpdatePhenotypeInput,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import {
  cultivars,
  phenoEvaluations,
  phenotypes,
  plantInstances,
  plantPhotos,
} from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso, toIsoNullable, toNumberNullable } from '../../utils/errors.js';

export const geneticsRouter = Router();

function serializeCultivar(row: typeof cultivars.$inferSelect): Cultivar {
  return {
    id: row.id,
    name: row.name,
    breeder: row.breeder,
    lineageNotes: row.lineageNotes,
    notes: row.notes,
    geneticProfile: row.geneticProfile ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function serializePhenotype(row: typeof phenotypes.$inferSelect): Phenotype {
  return {
    id: row.id,
    cultivarId: row.cultivarId,
    code: row.code,
    verdict: normalizePhenoVerdict(row.verdict),
    notes: row.notes,
    geneticProfile: row.geneticProfile ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function serializePlantInstance(row: typeof plantInstances.$inferSelect): PlantInstance {
  return {
    id: row.id,
    phenotypeId: row.phenotypeId,
    zoneId: row.zoneId,
    runId: row.runId,
    parentInstanceId: row.parentInstanceId,
    displayName: row.displayName,
    originType: row.originType as OriginType,
    generation: row.generation,
    sex: row.sex as PlantSex,
    role: row.role as PlantRole,
    stage: row.stage as PlantStage,
    status: row.status as PlantStatus,
    notes: row.notes,
    geneticProfile: row.geneticProfile ?? null,
    startedAt: toIso(row.startedAt),
    rootedAt: toIsoNullable(row.rootedAt),
    flippedAt: toIsoNullable(row.flippedAt),
    harvestedAt: toIsoNullable(row.harvestedAt),
    endedAt: toIsoNullable(row.endedAt),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function serializeEvaluation(row: typeof phenoEvaluations.$inferSelect): PhenoEvaluation {
  return {
    id: row.id,
    plantInstanceId: row.plantInstanceId,
    rootingSpeed: row.rootingSpeed,
    vigor: row.vigor,
    structureStretch: row.structureStretch,
    pestMoldResistance: row.pestMoldResistance,
    dryYieldGrams: toNumberNullable(row.dryYieldGrams),
    trichomesBagAppeal: row.trichomesBagAppeal,
    aromaScore: row.aromaScore,
    aromaTags: Array.isArray(row.aromaTags) ? row.aromaTags : [],
    smokeEffect: row.smokeEffect,
    notes: row.notes,
    evaluatedAt: toIso(row.evaluatedAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function serializePhoto(row: typeof plantPhotos.$inferSelect): PlantPhoto {
  return {
    id: row.id,
    plantInstanceId: row.plantInstanceId,
    plantEventId: row.plantEventId,
    caption: row.caption,
    mimeType: row.mimeType as PlantPhoto['mimeType'],
    width: row.width,
    height: row.height,
    sizeBytes: row.sizeBytes,
    url: `/api/photos/${row.id}/file`,
    capturedAt: toIso(row.capturedAt),
    createdAt: toIso(row.createdAt),
  };
}

geneticsRouter.get(
  '/cultivars',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();
    const rows = await db
      .select()
      .from(cultivars)
      .where(eq(cultivars.userId, userId))
      .orderBy(asc(cultivars.name));
    res.json(rows.map(serializeCultivar));
  }),
);

geneticsRouter.post(
  '/cultivars',
  validateBody(createCultivarSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreateCultivarInput;
    const db = getDb();
    const now = new Date();
    const row = {
      id: randomUUID(),
      userId,
      name: input.name,
      breeder: input.breeder ?? null,
      lineageNotes: input.lineageNotes ?? null,
      notes: input.notes ?? null,
      geneticProfile: cleanGeneticProfile(input.geneticProfile),
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(cultivars).values(row);
    res.status(201).json(serializeCultivar(row));
  }),
);

geneticsRouter.patch(
  '/cultivars/:id',
  validateBody(updateCultivarSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateCultivarInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(cultivars)
      .where(and(eq(cultivars.id, id), eq(cultivars.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Cultivar not found');
    }

    await db
      .update(cultivars)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.breeder !== undefined ? { breeder: input.breeder } : {}),
        ...(input.lineageNotes !== undefined ? { lineageNotes: input.lineageNotes } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.geneticProfile !== undefined
          ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(cultivars.id, id), eq(cultivars.userId, userId)));

    const refreshed = await db.select().from(cultivars).where(eq(cultivars.id, id)).limit(1);
    res.json(serializeCultivar(refreshed[0]!));
  }),
);

geneticsRouter.delete(
  '/cultivars/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select({ id: cultivars.id })
      .from(cultivars)
      .where(and(eq(cultivars.id, id), eq(cultivars.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Cultivar not found');
    }

    const linkedPhenos = await db
      .select({ id: phenotypes.id })
      .from(phenotypes)
      .where(and(eq(phenotypes.cultivarId, id), eq(phenotypes.userId, userId)));

    if (linkedPhenos.length > 0) {
      const linkedPlants = await db
        .select({ id: plantInstances.id })
        .from(plantInstances)
        .where(
          and(
            eq(plantInstances.userId, userId),
            inArray(
              plantInstances.phenotypeId,
              linkedPhenos.map((p) => p.id),
            ),
          ),
        )
        .limit(1);
      if (linkedPlants[0]) {
        throw new AppError(
          409,
          'CULTIVAR_HAS_PLANTS',
          'Cannot delete a cultivar while plants reference its phenotypes.',
        );
      }
    }

    await db.delete(cultivars).where(and(eq(cultivars.id, id), eq(cultivars.userId, userId)));
    res.status(204).end();
  }),
);

geneticsRouter.get(
  '/phenotypes',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const cultivarId = typeof req.query.cultivarId === 'string' ? req.query.cultivarId : undefined;
    const db = getDb();
    const rows = await db
      .select()
      .from(phenotypes)
      .where(
        cultivarId
          ? and(eq(phenotypes.userId, userId), eq(phenotypes.cultivarId, cultivarId))
          : eq(phenotypes.userId, userId),
      )
      .orderBy(asc(phenotypes.code));
    res.json(rows.map(serializePhenotype));
  }),
);

geneticsRouter.get(
  '/phenotypes/comparison',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const parsed = phenotypeComparisonFilterSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid comparison filter', parsed.error.flatten());
    }
    const filter: PhenotypeComparisonFilter = parsed.data;
    const db = getDb();

    const phenoRows = await db
      .select({
        phenotype: phenotypes,
        cultivar: cultivars,
      })
      .from(phenotypes)
      .innerJoin(cultivars, eq(phenotypes.cultivarId, cultivars.id))
      .where(
        and(
          eq(phenotypes.userId, userId),
          ...(filter.cultivarId ? [eq(phenotypes.cultivarId, filter.cultivarId)] : []),
          ...(filter.verdict ? [eq(phenotypes.verdict, filter.verdict)] : []),
        ),
      )
      .orderBy(asc(cultivars.name), asc(phenotypes.code));

    if (phenoRows.length === 0) {
      res.json([]);
      return;
    }

    const phenoIds = phenoRows.map((r) => r.phenotype.id);
    const plantRows = await db
      .select()
      .from(plantInstances)
      .where(
        and(
          eq(plantInstances.userId, userId),
          inArray(plantInstances.phenotypeId, phenoIds),
          ...(filter.runId ? [eq(plantInstances.runId, filter.runId)] : []),
        ),
      );

    const plantIds = plantRows.map((p) => p.id);
    const evalRows =
      plantIds.length > 0
        ? await db
            .select()
            .from(phenoEvaluations)
            .where(
              and(
                eq(phenoEvaluations.userId, userId),
                inArray(phenoEvaluations.plantInstanceId, plantIds),
              ),
            )
        : [];

    const photoRows =
      plantIds.length > 0
        ? await db
            .select()
            .from(plantPhotos)
            .where(
              and(eq(plantPhotos.userId, userId), inArray(plantPhotos.plantInstanceId, plantIds)),
            )
        : [];

    const instances = plantRows.map(serializePlantInstance);
    const evaluations = evalRows.map(serializeEvaluation);
    const photos = photoRows.map(serializePhoto);

    let rows = phenoRows.map(({ phenotype, cultivar }) =>
      computePhenotypeRollup(
        serializePhenotype(phenotype),
        serializeCultivar(cultivar),
        instances,
        evaluations,
        photos,
      ),
    );

    if (filter.runId) {
      rows = rows.filter((r) => r.instanceCount > 0);
    }

    res.json(rows);
  }),
);

geneticsRouter.post(
  '/phenotypes',
  validateBody(createPhenotypeSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as CreatePhenotypeInput;
    const db = getDb();

    const cultivarRows = await db
      .select()
      .from(cultivars)
      .where(and(eq(cultivars.id, input.cultivarId), eq(cultivars.userId, userId)))
      .limit(1);
    if (!cultivarRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Cultivar not found');
    }

    const now = new Date();
    const row = {
      id: randomUUID(),
      cultivarId: input.cultivarId,
      userId,
      code: input.code,
      verdict: input.verdict,
      notes: input.notes ?? null,
      geneticProfile: cleanGeneticProfile(input.geneticProfile),
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(phenotypes).values(row);
    res.status(201).json(serializePhenotype(row));
  }),
);

geneticsRouter.post(
  '/phenotypes/batch',
  validateBody(batchCreatePhenotypesSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as BatchCreatePhenotypesInput;
    const db = getDb();

    const cultivarRows = await db
      .select({ id: cultivars.id })
      .from(cultivars)
      .where(and(eq(cultivars.id, input.cultivarId), eq(cultivars.userId, userId)))
      .limit(1);
    if (!cultivarRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Cultivar not found');
    }

    const codes = Array.from({ length: input.count }, (_, idx) =>
      formatPhenoCode(input.prefix, input.startNumber + idx, input.padLength),
    );

    const existingRows = await db
      .select({ code: phenotypes.code })
      .from(phenotypes)
      .where(and(eq(phenotypes.userId, userId), eq(phenotypes.cultivarId, input.cultivarId)));

    const existingSet = new Set(existingRows.map((r) => r.code.toLowerCase()));
    const conflicts = codes.filter((code) => existingSet.has(code.toLowerCase()));
    if (conflicts.length > 0) {
      throw new AppError(
        409,
        'CONFLICT',
        `Phenotype code(s) already exist for this cultivar: ${conflicts.slice(0, 5).join(', ')}${
          conflicts.length > 5 ? ` (+${conflicts.length - 5} more)` : ''
        }`,
      );
    }

    const now = new Date();
    const rows = codes.map((code) => ({
      id: randomUUID(),
      cultivarId: input.cultivarId,
      userId,
      code,
      verdict: input.verdict,
      notes: input.notes ?? null,
      geneticProfile: null,
      createdAt: now,
      updatedAt: now,
    }));

    await db.insert(phenotypes).values(rows);
    res.status(201).json(rows.map(serializePhenotype));
  }),
);

geneticsRouter.patch(
  '/phenotypes/:id',
  validateBody(updatePhenotypeSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdatePhenotypeInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(phenotypes)
      .where(and(eq(phenotypes.id, id), eq(phenotypes.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Phenotype not found');
    }

    await db
      .update(phenotypes)
      .set({
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.verdict !== undefined ? { verdict: input.verdict } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.geneticProfile !== undefined
          ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(phenotypes.id, id), eq(phenotypes.userId, userId)));

    const refreshed = await db.select().from(phenotypes).where(eq(phenotypes.id, id)).limit(1);
    res.json(serializePhenotype(refreshed[0]!));
  }),
);

geneticsRouter.delete(
  '/phenotypes/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select({ id: phenotypes.id })
      .from(phenotypes)
      .where(and(eq(phenotypes.id, id), eq(phenotypes.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Phenotype not found');
    }

    const linkedPlants = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(and(eq(plantInstances.phenotypeId, id), eq(plantInstances.userId, userId)))
      .limit(1);
    if (linkedPlants[0]) {
      throw new AppError(
        409,
        'PHENOTYPE_HAS_PLANTS',
        'Cannot delete a phenotype while plant instances reference it.',
      );
    }

    await db.delete(phenotypes).where(and(eq(phenotypes.id, id), eq(phenotypes.userId, userId)));
    res.status(204).end();
  }),
);
