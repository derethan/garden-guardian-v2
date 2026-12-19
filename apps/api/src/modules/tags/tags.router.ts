import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  assignTagInputSchema,
  batchCreateTagsSchema,
  formatTagCode,
  tagCodeSchema,
  updateQrTagSchema,
  type AssignTagInput,
  type BatchCreateTagsInput,
  type PlantStatus,
  type QrTag,
  type QrTagWithAssignment,
  type TagAssignment,
  type TagAssignmentWithPlant,
  type TagResolution,
  type UpdateQrTagInput,
} from '@gg/shared';
import { getDb, type AppDb } from '../../db/index.js';
import { plantInstances, qrTags, tagAssignments } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso, toIsoNullable } from '../../utils/errors.js';
import { fetchPlantSummaries, fetchPlantSummaryById } from '../plants/plantSummary.js';

export const tagsRouter = Router();

function serializeTag(row: typeof qrTags.$inferSelect): QrTag {
  return {
    id: row.id,
    tagCode: row.tagCode,
    label: row.label,
    createdAt: toIso(row.createdAt),
  };
}

function serializeAssignment(
  row: typeof tagAssignments.$inferSelect,
  tagCode: string,
): TagAssignment {
  return {
    id: row.id,
    tagId: row.tagId,
    tagCode,
    plantInstanceId: row.plantInstanceId,
    assignedAt: toIso(row.assignedAt),
    unassignedAt: toIsoNullable(row.unassignedAt),
  };
}

async function resolveTagInternal(
  db: AppDb,
  userId: string,
  rawTagCode: string,
): Promise<TagResolution> {
  const parsed = tagCodeSchema.safeParse(rawTagCode);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_TAG_CODE', 'Invalid QR tag code format');
  }
  const tagCode = parsed.data;

  let tagRows = await db
    .select()
    .from(qrTags)
    .where(and(eq(qrTags.userId, userId), eq(qrTags.tagCode, tagCode)))
    .limit(1);

  if (!tagRows[0]) {
    // Auto-register scanned tag codes so newly printed stakes work immediately
    const newTag = {
      id: randomUUID(),
      userId,
      tagCode,
      label: null,
      createdAt: new Date(),
    };
    await db.insert(qrTags).values(newTag);
    tagRows = [newTag];
  }

  const tag = tagRows[0]!;

  const historyRows = await db
    .select({
      assignment: tagAssignments,
      plantDisplayName: plantInstances.displayName,
      plantStatus: plantInstances.status,
    })
    .from(tagAssignments)
    .innerJoin(plantInstances, eq(tagAssignments.plantInstanceId, plantInstances.id))
    .where(eq(tagAssignments.tagId, tag.id))
    .orderBy(desc(tagAssignments.assignedAt));

  const activeRow = historyRows.find((r) => r.assignment.unassignedAt === null) ?? null;
  const activePlant = activeRow
    ? await fetchPlantSummaryById(db, userId, activeRow.assignment.plantInstanceId)
    : null;

  const history: TagAssignmentWithPlant[] = historyRows.map((r) => ({
    ...serializeAssignment(r.assignment, tag.tagCode),
    plantDisplayName: r.plantDisplayName,
    plantStatus: r.plantStatus as PlantStatus,
  }));

  return {
    tag: serializeTag(tag),
    status: activeRow && activePlant ? 'assigned' : 'unassigned',
    plant: activePlant,
    activeAssignment: activeRow ? serializeAssignment(activeRow.assignment, tag.tagCode) : null,
    history,
  };
}

tagsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();

    const tags = await db
      .select()
      .from(qrTags)
      .where(eq(qrTags.userId, userId))
      .orderBy(asc(qrTags.tagCode));

    if (tags.length === 0) {
      res.json([]);
      return;
    }

    const tagIds = tags.map((t) => t.id);
    const assignments = await db
      .select()
      .from(tagAssignments)
      .where(inArray(tagAssignments.tagId, tagIds));

    const activeByTagId = new Map<string, typeof tagAssignments.$inferSelect>();
    const countByTagId = new Map<string, number>();
    const activePlantIds: string[] = [];

    for (const a of assignments) {
      countByTagId.set(a.tagId, (countByTagId.get(a.tagId) ?? 0) + 1);
      if (a.unassignedAt === null) {
        activeByTagId.set(a.tagId, a);
        activePlantIds.push(a.plantInstanceId);
      }
    }

    const plants =
      activePlantIds.length > 0
        ? await fetchPlantSummaries(db, userId, {}, activePlantIds)
        : [];
    const plantById = new Map(plants.map((p) => [p.id, p]));

    const result: QrTagWithAssignment[] = tags.map((t) => {
      const active = activeByTagId.get(t.id) ?? null;
      return {
        tag: serializeTag(t),
        activeAssignment: active ? serializeAssignment(active, t.tagCode) : null,
        activePlant: active ? (plantById.get(active.plantInstanceId) ?? null) : null,
        historyCount: countByTagId.get(t.id) ?? 0,
      };
    });

    res.json(result);
  }),
);

tagsRouter.post(
  '/batch',
  validateBody(batchCreateTagsSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as BatchCreateTagsInput;
    const db = getDb();

    const codes = Array.from({ length: input.count }, (_, idx) =>
      formatTagCode(input.prefix, input.startNumber + idx, input.padLength),
    );

    const existing = await db
      .select({ tagCode: qrTags.tagCode })
      .from(qrTags)
      .where(and(eq(qrTags.userId, userId), inArray(qrTags.tagCode, codes)));
    const existingSet = new Set(existing.map((e) => e.tagCode));

    const now = new Date();
    const toInsert = codes
      .filter((code) => !existingSet.has(code))
      .map((tagCode) => ({
        id: randomUUID(),
        userId,
        tagCode,
        label: null,
        createdAt: now,
      }));

    if (toInsert.length > 0) {
      await db.insert(qrTags).values(toInsert);
    }

    const allRequested = await db
      .select()
      .from(qrTags)
      .where(and(eq(qrTags.userId, userId), inArray(qrTags.tagCode, codes)))
      .orderBy(asc(qrTags.tagCode));

    res.status(201).json(allRequested.map(serializeTag));
  }),
);

tagsRouter.get(
  '/resolve/:tagCode',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();
    const resolution = await resolveTagInternal(db, userId, String(req.params.tagCode));
    res.json(resolution);
  }),
);

tagsRouter.post(
  '/:tagCode/assign',
  validateBody(assignTagInputSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const input = req.body as AssignTagInput;
    const parsedCode = tagCodeSchema.safeParse(req.params.tagCode);
    if (!parsedCode.success) {
      throw new AppError(400, 'INVALID_TAG_CODE', 'Invalid QR tag code format');
    }
    const tagCode = parsedCode.data;
    const db = getDb();

    const plantRows = await db
      .select()
      .from(plantInstances)
      .where(and(eq(plantInstances.id, input.plantInstanceId), eq(plantInstances.userId, userId)))
      .limit(1);
    if (!plantRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Target plant not found');
    }

    const now = new Date();

    await db.transaction(async (tx) => {
      let tagRows = await tx
        .select()
        .from(qrTags)
        .where(and(eq(qrTags.userId, userId), eq(qrTags.tagCode, tagCode)))
        .limit(1);

      let tagId = tagRows[0]?.id;
      if (!tagId) {
        tagId = randomUUID();
        await tx.insert(qrTags).values({
          id: tagId,
          userId,
          tagCode,
          label: null,
          createdAt: now,
        });
      }

      const activeRows = await tx
        .select({
          assignment: tagAssignments,
          plantDisplayName: plantInstances.displayName,
        })
        .from(tagAssignments)
        .innerJoin(plantInstances, eq(tagAssignments.plantInstanceId, plantInstances.id))
        .where(and(eq(tagAssignments.tagId, tagId), isNull(tagAssignments.unassignedAt)))
        .limit(1);

      const currentActive = activeRows[0];
      if (currentActive) {
        if (currentActive.assignment.plantInstanceId === input.plantInstanceId) {
          return; // Already assigned to this plant (idempotent)
        }
        if (!input.forceReassign) {
          throw new AppError(
            409,
            'TAG_ALREADY_ASSIGNED',
            `Tag ${tagCode} is currently assigned to ${currentActive.plantDisplayName}`,
            {
              currentPlantId: currentActive.assignment.plantInstanceId,
              currentPlantName: currentActive.plantDisplayName,
            },
          );
        }

        await tx
          .update(tagAssignments)
          .set({ unassignedAt: now })
          .where(eq(tagAssignments.id, currentActive.assignment.id));
      }

      await tx.insert(tagAssignments).values({
        id: randomUUID(),
        tagId,
        plantInstanceId: input.plantInstanceId,
        assignedAt: now,
        unassignedAt: null,
      });
    });

    const resolution = await resolveTagInternal(db, userId, tagCode);
    res.json(resolution);
  }),
);

tagsRouter.post(
  '/:tagCode/release',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const parsedCode = tagCodeSchema.safeParse(req.params.tagCode);
    if (!parsedCode.success) {
      throw new AppError(400, 'INVALID_TAG_CODE', 'Invalid QR tag code format');
    }
    const tagCode = parsedCode.data;
    const db = getDb();

    const tagRows = await db
      .select()
      .from(qrTags)
      .where(and(eq(qrTags.userId, userId), eq(qrTags.tagCode, tagCode)))
      .limit(1);

    if (tagRows[0]) {
      await db
        .update(tagAssignments)
        .set({ unassignedAt: new Date() })
        .where(and(eq(tagAssignments.tagId, tagRows[0].id), isNull(tagAssignments.unassignedAt)));
    }

    const resolution = await resolveTagInternal(db, userId, tagCode);
    res.json(resolution);
  }),
);

tagsRouter.patch(
  '/:id',
  validateBody(updateQrTagSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdateQrTagInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(qrTags)
      .where(and(eq(qrTags.id, id), eq(qrTags.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'QR tag not found');
    }

    await db
      .update(qrTags)
      .set({
        ...(input.tagCode !== undefined ? { tagCode: input.tagCode } : {}),
        ...(input.label !== undefined ? { label: input.label } : {}),
      })
      .where(and(eq(qrTags.id, id), eq(qrTags.userId, userId)));

    const refreshed = await db.select().from(qrTags).where(eq(qrTags.id, id)).limit(1);
    res.json(serializeTag(refreshed[0]!));
  }),
);

tagsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const existing = await db
      .select()
      .from(qrTags)
      .where(and(eq(qrTags.id, id), eq(qrTags.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'QR tag not found');
    }

    const active = await db
      .select({ id: tagAssignments.id })
      .from(tagAssignments)
      .where(and(eq(tagAssignments.tagId, id), isNull(tagAssignments.unassignedAt)))
      .limit(1);
    if (active[0]) {
      throw new AppError(
        409,
        'TAG_CURRENTLY_ASSIGNED',
        'Cannot delete a QR tag while it is assigned to a plant. Release the tag first.',
      );
    }

    await db.delete(qrTags).where(and(eq(qrTags.id, id), eq(qrTags.userId, userId)));
    res.status(204).end();
  }),
);
