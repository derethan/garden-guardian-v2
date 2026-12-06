import { and, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import type {
  OriginType,
  PhenoVerdict,
  PlantFilter,
  PlantRole,
  PlantSex,
  PlantStage,
  PlantStatus,
  PlantSummary,
} from '@gg/shared';
import type { AppDb } from '../../db/index.js';
import {
  cultivars,
  growRuns,
  phenotypes,
  plantInstances,
  qrTags,
  spaces,
  tagAssignments,
  zones,
} from '../../db/schema.js';
import { toIso, toIsoNullable } from '../../utils/errors.js';

export async function fetchPlantSummaries(
  db: AppDb,
  userId: string,
  filter: PlantFilter = {},
  plantIds?: string[],
): Promise<PlantSummary[]> {
  const conditions: SQL[] = [eq(plantInstances.userId, userId)];

  if (plantIds) {
    if (plantIds.length === 0) return [];
    conditions.push(inArray(plantInstances.id, plantIds));
  }
  if (filter.zoneId) conditions.push(eq(plantInstances.zoneId, filter.zoneId));
  if (filter.runId) conditions.push(eq(plantInstances.runId, filter.runId));
  if (filter.phenotypeId) conditions.push(eq(plantInstances.phenotypeId, filter.phenotypeId));
  if (filter.cultivarId) conditions.push(eq(phenotypes.cultivarId, filter.cultivarId));
  if (filter.stage) conditions.push(eq(plantInstances.stage, filter.stage));
  if (filter.role) conditions.push(eq(plantInstances.role, filter.role));
  if (filter.status) conditions.push(eq(plantInstances.status, filter.status));

  const rows = await db
    .select({
      plant: plantInstances,
      phenotype: phenotypes,
      cultivar: cultivars,
      zone: zones,
      space: spaces,
      run: growRuns,
    })
    .from(plantInstances)
    .innerJoin(phenotypes, eq(plantInstances.phenotypeId, phenotypes.id))
    .innerJoin(cultivars, eq(phenotypes.cultivarId, cultivars.id))
    .innerJoin(zones, eq(plantInstances.zoneId, zones.id))
    .innerJoin(spaces, eq(zones.spaceId, spaces.id))
    .leftJoin(growRuns, eq(plantInstances.runId, growRuns.id))
    .where(and(...conditions))
    .orderBy(desc(plantInstances.createdAt));

  if (rows.length === 0) {
    return [];
  }

  const ids = rows.map((r) => r.plant.id);
  const activeTags = await db
    .select({
      plantInstanceId: tagAssignments.plantInstanceId,
      tagCode: qrTags.tagCode,
    })
    .from(tagAssignments)
    .innerJoin(qrTags, eq(tagAssignments.tagId, qrTags.id))
    .where(and(inArray(tagAssignments.plantInstanceId, ids), isNull(tagAssignments.unassignedAt)));

  const tagByPlantId = new Map<string, string>();
  for (const t of activeTags) {
    tagByPlantId.set(t.plantInstanceId, t.tagCode);
  }

  let summaries: PlantSummary[] = rows.map(({ plant, phenotype, cultivar, zone, space, run }) => ({
    id: plant.id,
    phenotypeId: plant.phenotypeId,
    zoneId: plant.zoneId,
    runId: plant.runId,
    parentInstanceId: plant.parentInstanceId,
    displayName: plant.displayName,
    originType: plant.originType as OriginType,
    generation: plant.generation,
    sex: plant.sex as PlantSex,
    role: plant.role as PlantRole,
    stage: plant.stage as PlantStage,
    status: plant.status as PlantStatus,
    notes: plant.notes,
    startedAt: toIso(plant.startedAt),
    rootedAt: toIsoNullable(plant.rootedAt),
    flippedAt: toIsoNullable(plant.flippedAt),
    harvestedAt: toIsoNullable(plant.harvestedAt),
    endedAt: toIsoNullable(plant.endedAt),
    createdAt: toIso(plant.createdAt),
    updatedAt: toIso(plant.updatedAt),
    cultivarId: cultivar.id,
    cultivarName: cultivar.name,
    phenotypeCode: phenotype.code,
    phenotypeVerdict: phenotype.verdict as PhenoVerdict,
    zoneName: zone.name,
    spaceId: space.id,
    spaceName: space.name,
    runName: run?.name ?? null,
    activeTagCode: tagByPlantId.get(plant.id) ?? null,
  }));

  if (filter.search) {
    const q = filter.search.toLowerCase();
    summaries = summaries.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.phenotypeCode.toLowerCase().includes(q) ||
        s.cultivarName.toLowerCase().includes(q) ||
        (s.activeTagCode?.toLowerCase().includes(q) ?? false),
    );
  }

  return summaries;
}

export async function fetchPlantSummaryById(
  db: AppDb,
  userId: string,
  plantId: string,
): Promise<PlantSummary | null> {
  const list = await fetchPlantSummaries(db, userId, {}, [plantId]);
  return list[0] ?? null;
}
