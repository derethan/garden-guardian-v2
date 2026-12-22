import type { GeneticProfileSource, PlantStage, PlantStatus } from './enums.js';
import type {
  Cultivar,
  GeneticProfile,
  LineageTreeNode,
  PhenoEvaluation,
  Phenotype,
  PhenotypeComparisonRow,
  PlantInstance,
  PlantPhoto,
  PlantSummary,
} from './schemas.js';

const MS_PER_DAY = 86_400_000;
const TAG_CODE_REGEX = /^[A-Za-z0-9_-]{2,32}$/;

export const GENETIC_PROFILE_KEYS: ReadonlyArray<keyof GeneticProfile> = [
  'seedType',
  'geneticLean',
  'floweringDaysMin',
  'floweringDaysMax',
  'vegDaysTarget',
  'rootingDaysTarget',
  'stretchLevel',
  'yieldPotential',
  'expectedYieldText',
  'thcRange',
  'cbdRange',
  'expectedAromas',
  'breederUrl',
];

/**
 * Strips undefined/null/empty entries from a GeneticProfile so overrides only
 * persist fields explicitly set at that level. Returns null if empty.
 */
export function cleanGeneticProfile(
  profile?: GeneticProfile | null,
): GeneticProfile | null {
  if (!profile) return null;
  const cleaned: GeneticProfile = {};
  let hasAny = false;

  for (const key of GENETIC_PROFILE_KEYS) {
    const val = profile[key];
    if (val === undefined || val === null) continue;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) continue;
      (cleaned as Record<string, unknown>)[key] = trimmed;
      hasAny = true;
    } else if (Array.isArray(val)) {
      const items = Array.from(
        new Set(val.map((v) => v.trim()).filter((v) => v.length > 0)),
      );
      if (items.length === 0) continue;
      (cleaned as Record<string, unknown>)[key] = items;
      hasAny = true;
    } else {
      (cleaned as Record<string, unknown>)[key] = val;
      hasAny = true;
    }
  }

  return hasAny ? cleaned : null;
}

export interface InheritedProfileLayer {
  source: GeneticProfileSource;
  profile?: GeneticProfile | null;
}

export interface ResolvedGeneticProfile {
  effective: GeneticProfile | null;
  sources: Partial<Record<keyof GeneticProfile, GeneticProfileSource>>;
}

/**
 * Resolves a plant's effective GeneticProfile by walking layers from broadest
 * baseline to most specific override:
 *   Cultivar (seed-pack baseline) -> Phenotype -> Ancestor plant(s) -> Current plant.
 */
export function resolveInheritedGeneticProfile(
  layers: ReadonlyArray<InheritedProfileLayer>,
): ResolvedGeneticProfile {
  const effective: GeneticProfile = {};
  const sources: Partial<Record<keyof GeneticProfile, GeneticProfileSource>> = {};
  let hasAny = false;

  for (const layer of layers) {
    const cleaned = cleanGeneticProfile(layer.profile);
    if (!cleaned) continue;
    for (const key of GENETIC_PROFILE_KEYS) {
      const val = cleaned[key];
      if (val !== undefined && val !== null) {
        (effective as Record<string, unknown>)[key] = val;
        sources[key] = layer.source;
        hasAny = true;
      }
    }
  }

  return {
    effective: hasAny ? effective : null,
    sources,
  };
}

export function formatTagCode(prefix: string, num: number, padLength = 3): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  return `${cleanPrefix}${String(num).padStart(padLength, '0')}`;
}

export function formatPhenoCode(prefix: string, num: number, padLength = 2): string {
  const cleanPrefix = prefix.trim();
  return `${cleanPrefix}${String(num).padStart(padLength, '0')}`;
}

export function suggestPhenoPrefix(cultivarName: string, existingCodes: string[] = []): string {
  // Prefer matching the prefix pattern of existing numbered codes for this cultivar (e.g. "BD-04" -> "BD-")
  for (let i = existingCodes.length - 1; i >= 0; i -= 1) {
    const match = existingCodes[i]?.trim().match(/^(.+?)(\d+)$/);
    if (match?.[1]) {
      return match[1];
    }
  }

  // Otherwise derive short uppercase initials from the cultivar name (e.g. "Blue Dream F2" -> "BD-")
  const words = cultivarName
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length > 0 && !/^(F\d+|S\d+|BX\d+|R\d+|AUTO|FEM|REG)$/i.test(w));

  if (words.length >= 2) {
    const initials = words
      .slice(0, 3)
      .map((w) => w[0]!.toUpperCase())
      .join('');
    return `${initials}-`;
  }

  const single = words[0] ?? cultivarName.replace(/[^A-Za-z0-9]/g, '');
  if (single.length > 0) {
    return `${single.slice(0, 3).toUpperCase()}-`;
  }

  return 'PH-';
}

export function suggestNextPhenoNumber(prefix: string, existingCodes: string[]): number {
  const normalizedPrefix = prefix.trim().toLowerCase();
  let maxNum = 0;
  for (const rawCode of existingCodes) {
    const code = rawCode.trim();
    if (!code.toLowerCase().startsWith(normalizedPrefix)) continue;
    const suffix = code.slice(normalizedPrefix.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return maxNum + 1;
}

export function suggestNextPhenoCode(sourceCode: string, existingCodes: string[]): string {
  const trimmed = sourceCode.trim();
  const match = trimmed.match(/^(.+?)(\d+)$/);
  if (match?.[1] && match[2]) {
    const prefix = match[1];
    const padLength = Math.max(2, match[2].length);
    const nextNum = suggestNextPhenoNumber(prefix, existingCodes);
    return formatPhenoCode(prefix, nextNum, padLength);
  }
  const basePrefix = trimmed ? `${trimmed}-` : 'PH-';
  const nextNum = Math.max(2, suggestNextPhenoNumber(basePrefix, existingCodes));
  return formatPhenoCode(basePrefix, nextNum, 2);
}

export function parseTagCodeFromScan(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  // Handle full URLs or relative paths containing /t/<tagCode>
  const pathMatch = trimmed.match(/(?:^|\/)t\/([A-Za-z0-9_-]{2,32})(?:[/?#]|$)/i);
  if (pathMatch?.[1]) {
    return pathMatch[1].toUpperCase();
  }

  // Strip URL query/hash if someone scanned a plain path segment
  const candidate = trimmed.split(/[?#]/)[0]?.trim() ?? '';
  if (TAG_CODE_REGEX.test(candidate)) {
    return candidate.toUpperCase();
  }

  return null;
}

export function deriveStageMilestones(
  current: Pick<
    PlantInstance,
    'originType' | 'stage' | 'status' | 'rootedAt' | 'flippedAt' | 'harvestedAt'
  >,
  nextStage: PlantStage,
  occurredAt: string,
): Partial<Pick<PlantInstance, 'rootedAt' | 'flippedAt' | 'harvestedAt' | 'status'>> {
  const updates: Partial<
    Pick<PlantInstance, 'rootedAt' | 'flippedAt' | 'harvestedAt' | 'status'>
  > = {};

  if (
    nextStage === 'veg' &&
    (current.stage === 'clone' || current.originType === 'clone') &&
    !current.rootedAt
  ) {
    updates.rootedAt = occurredAt;
  }

  if (nextStage === 'flower' && !current.flippedAt) {
    updates.flippedAt = occurredAt;
  }

  if (nextStage === 'dry' || nextStage === 'cure') {
    if (!current.harvestedAt) {
      updates.harvestedAt = occurredAt;
    }
    if (current.status === ('active' satisfies PlantStatus)) {
      updates.status = 'harvested';
    }
  }

  return updates;
}

export function computeDaysToRoot(
  plant: Pick<PlantInstance, 'startedAt' | 'rootedAt'>,
): number | null {
  if (!plant.rootedAt) {
    return null;
  }
  const startMs = Date.parse(plant.startedAt);
  const rootMs = Date.parse(plant.rootedAt);
  if (Number.isNaN(startMs) || Number.isNaN(rootMs)) {
    return null;
  }
  return Math.max(0, Math.round((rootMs - startMs) / MS_PER_DAY));
}

export function computeFloweringDays(
  plant: Pick<PlantInstance, 'flippedAt' | 'harvestedAt'>,
  nowIso?: string,
): number | null {
  if (!plant.flippedAt) {
    return null;
  }
  const flipMs = Date.parse(plant.flippedAt);
  const endSource = plant.harvestedAt ?? nowIso ?? new Date().toISOString();
  const endMs = Date.parse(endSource);
  if (Number.isNaN(flipMs) || Number.isNaN(endMs)) {
    return null;
  }
  return Math.max(0, Math.round((endMs - flipMs) / MS_PER_DAY));
}

export function buildLineageTree(plants: PlantSummary[]): LineageTreeNode[] {
  const byId = new Map<string, PlantSummary>();
  const childrenByParent = new Map<string, PlantSummary[]>();

  for (const plant of plants) {
    byId.set(plant.id, plant);
  }

  const roots: PlantSummary[] = [];
  for (const plant of plants) {
    if (!plant.parentInstanceId || !byId.has(plant.parentInstanceId)) {
      roots.push(plant);
    } else {
      const list = childrenByParent.get(plant.parentInstanceId) ?? [];
      list.push(plant);
      childrenByParent.set(plant.parentInstanceId, list);
    }
  }

  const sortPlants = (a: PlantSummary, b: PlantSummary): number => {
    if (a.generation !== b.generation) return a.generation - b.generation;
    const dateDiff = Date.parse(a.startedAt) - Date.parse(b.startedAt);
    if (!Number.isNaN(dateDiff) && dateDiff !== 0) return dateDiff;
    return a.displayName.localeCompare(b.displayName);
  };

  const visited = new Set<string>();
  const buildNode = (plant: PlantSummary): LineageTreeNode => {
    visited.add(plant.id);
    const rawChildren = (childrenByParent.get(plant.id) ?? []).slice().sort(sortPlants);
    const children: LineageTreeNode[] = [];
    for (const child of rawChildren) {
      if (!visited.has(child.id)) {
        children.push(buildNode(child));
      }
    }
    return { plant, children };
  };

  return roots.slice().sort(sortPlants).map(buildNode);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function averageNullable(values: Array<number | null | undefined>): number | null {
  let sum = 0;
  let count = 0;
  for (const val of values) {
    if (typeof val === 'number' && !Number.isNaN(val)) {
      sum += val;
      count += 1;
    }
  }
  return count > 0 ? round1(sum / count) : null;
}

export function computePhenotypeRollup(
  phenotype: Phenotype,
  cultivar: Cultivar,
  instances: PlantInstance[],
  evaluations: PhenoEvaluation[],
  photos: PlantPhoto[],
): PhenotypeComparisonRow {
  const phenoInstances = instances.filter((p) => p.phenotypeId === phenotype.id);
  const instanceIds = new Set(phenoInstances.map((p) => p.id));
  const phenoEvals = evaluations.filter((e) => instanceIds.has(e.plantInstanceId));
  const phenoPhotos = photos
    .filter((ph) => instanceIds.has(ph.plantInstanceId))
    .slice()
    .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));

  const avgRootingSpeed = averageNullable(phenoEvals.map((e) => e.rootingSpeed));
  const avgVigor = averageNullable(phenoEvals.map((e) => e.vigor));
  const avgStructureStretch = averageNullable(phenoEvals.map((e) => e.structureStretch));
  const avgPestMoldResistance = averageNullable(phenoEvals.map((e) => e.pestMoldResistance));
  const avgTrichomesBagAppeal = averageNullable(phenoEvals.map((e) => e.trichomesBagAppeal));
  const avgAromaScore = averageNullable(phenoEvals.map((e) => e.aromaScore));
  const avgSmokeEffect = averageNullable(phenoEvals.map((e) => e.smokeEffect));

  const ratingDimensions = [
    avgRootingSpeed,
    avgVigor,
    avgStructureStretch,
    avgPestMoldResistance,
    avgTrichomesBagAppeal,
    avgAromaScore,
    avgSmokeEffect,
  ];
  const avgOverallScore = averageNullable(ratingDimensions);

  const yieldValues = phenoEvals
    .map((e) => e.dryYieldGrams)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  const totalDryYieldGrams =
    yieldValues.length > 0 ? round1(yieldValues.reduce((acc, v) => acc + v, 0)) : null;
  const avgDryYieldGrams = averageNullable(yieldValues);

  const daysToRootList = phenoInstances
    .filter((p) => p.originType === 'clone' && p.rootedAt !== null)
    .map((p) => computeDaysToRoot(p));
  const avgDaysToRoot = averageNullable(daysToRootList);

  const completedFloweringDaysList = phenoInstances
    .filter((p) => p.flippedAt !== null && p.harvestedAt !== null)
    .map((p) => computeFloweringDays(p));
  const avgFloweringDays = averageNullable(completedFloweringDaysList);

  const tagFrequency = new Map<string, number>();
  for (const ev of phenoEvals) {
    for (const tag of ev.aromaTags) {
      const clean = tag.trim();
      if (clean) {
        tagFrequency.set(clean, (tagFrequency.get(clean) ?? 0) + 1);
      }
    }
  }
  const aromaTags = Array.from(tagFrequency.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .map(([tag]) => tag);

  const latestEvaluatedAt =
    phenoEvals.length > 0
      ? phenoEvals
          .map((e) => e.updatedAt)
          .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
      : null;

  return {
    phenotype,
    cultivar,
    instanceCount: phenoInstances.length,
    activeCount: phenoInstances.filter((p) => p.status === 'active').length,
    harvestedCount: phenoInstances.filter((p) => p.status === 'harvested').length,
    avgRootingSpeed,
    avgVigor,
    avgStructureStretch,
    avgPestMoldResistance,
    avgTrichomesBagAppeal,
    avgAromaScore,
    avgSmokeEffect,
    avgOverallScore,
    totalDryYieldGrams,
    avgDryYieldGrams,
    avgDaysToRoot,
    avgFloweringDays,
    aromaTags,
    thumbnailUrl: phenoPhotos[0]?.url ?? null,
    latestEvaluatedAt,
  };
}
