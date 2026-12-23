import type { GeneticProfileSource, PhenoVerdict, PlantStage, PlantStatus } from './enums.js';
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

export type GrowthPhaseStatus = 'completed' | 'current' | 'upcoming';

export interface GrowthPhaseSegment {
  stage: PlantStage;
  label: string;
  status: GrowthPhaseStatus;
  startMs: number;
  endMs: number;
  elapsedDays: number | null;
  targetDaysMin: number | null;
  targetDaysMax: number | null;
  isProjected: boolean;
}

export interface HarvestWindowForecast {
  minDateIso: string;
  maxDateIso: string;
  minMs: number;
  maxMs: number;
  daysUntilMin: number;
  daysUntilMax: number;
  inWindow: boolean;
  pastWindowDays: number;
  isEstimatedFromVeg: boolean;
}

export interface GrowthProjection {
  cycleStartMs: number;
  nowMs: number;
  projectedEndMs: number;
  totalAgeDays: number;
  phases: GrowthPhaseSegment[];
  currentPhaseLabel: string;
  headline: string;
  currentPhaseProgressPct: number | null;
  harvestWindow: HarvestWindowForecast | null;
  targetFlipDateIso: string | null;
  hasBreederTargets: boolean;
}

function formatDayRange(min: number | null, max: number | null): string {
  if (min != null && max != null) {
    return min === max ? `${min}d` : `${min}–${max}d`;
  }
  if (min != null) return `${min}d`;
  if (max != null) return `${max}d`;
  return '';
}

/**
 * Computes a plant's lifecycle timeline segments and maturity/harvest forecasts
 * from actual milestone timestamps combined with inherited Seed-Pack / Breeder baselines.
 */
export function computeGrowthProjection(
  plant: Pick<
    PlantSummary,
    | 'originType'
    | 'role'
    | 'stage'
    | 'status'
    | 'startedAt'
    | 'rootedAt'
    | 'flippedAt'
    | 'harvestedAt'
    | 'endedAt'
    | 'effectiveGeneticProfile'
  >,
  nowIso: string = new Date().toISOString(),
): GrowthProjection {
  const startMs = Date.parse(plant.startedAt);
  const nowMs = Date.parse(nowIso);
  const endedMs = plant.endedAt ? Date.parse(plant.endedAt) : null;
  const harvestedMs = plant.harvestedAt ? Date.parse(plant.harvestedAt) : null;
  const rootedMs = plant.rootedAt ? Date.parse(plant.rootedAt) : null;
  const flippedMs = plant.flippedAt ? Date.parse(plant.flippedAt) : null;

  const isEnded =
    plant.status === 'culled' ||
    plant.status === 'archived' ||
    plant.status === 'harvested' ||
    plant.stage === 'dry' ||
    plant.stage === 'cure';

  const effectiveNowMs =
    endedMs != null
      ? Math.min(nowMs, endedMs)
      : harvestedMs != null && isEnded
        ? Math.min(nowMs, harvestedMs)
        : nowMs;

  const totalAgeDays = Math.max(0, Math.floor((effectiveNowMs - startMs) / MS_PER_DAY));
  const profile = plant.effectiveGeneticProfile ?? null;

  const rootTarget = profile?.rootingDaysTarget ?? null;
  const vegTarget = profile?.vegDaysTarget ?? null;
  const flowerMin = profile?.floweringDaysMin ?? null;
  const flowerMax = profile?.floweringDaysMax ?? flowerMin;
  const hasBreederTargets = Boolean(rootTarget || vegTarget || flowerMin || flowerMax);

  const phases: GrowthPhaseSegment[] = [];
  let cursorMs = startMs;
  let targetFlipDateIso: string | null = null;
  let harvestWindow: HarvestWindowForecast | null = null;
  let currentPhaseProgressPct: number | null = null;

  // 1. Clone / Germination phase
  if (plant.originType === 'clone') {
    const isCurrent = plant.stage === 'clone' && !isEnded;
    const target = rootTarget ?? 10;
    const elapsed = Math.max(
      0,
      Math.floor(
        ((rootedMs ?? (isCurrent ? effectiveNowMs : cursorMs + target * MS_PER_DAY)) - startMs) /
          MS_PER_DAY,
      ),
    );
    const endMs =
      rootedMs != null
        ? Math.max(startMs + MS_PER_DAY, rootedMs)
        : isCurrent
          ? Math.max(effectiveNowMs, startMs + target * MS_PER_DAY)
          : Math.min(flippedMs ?? effectiveNowMs, startMs + target * MS_PER_DAY);

    phases.push({
      stage: 'clone',
      label: 'Clone',
      status: isCurrent ? 'current' : 'completed',
      startMs,
      endMs: Math.max(startMs + MS_PER_DAY, endMs),
      elapsedDays: elapsed,
      targetDaysMin: rootTarget,
      targetDaysMax: rootTarget,
      isProjected: isCurrent && rootedMs == null,
    });
    if (isCurrent && rootTarget != null && rootTarget > 0) {
      currentPhaseProgressPct = Math.min(100, Math.round((elapsed / rootTarget) * 100));
    }
    cursorMs = Math.max(startMs + MS_PER_DAY, endMs);
  } else if (plant.stage === 'germination' || (rootedMs != null && rootedMs > startMs)) {
    const isCurrent = plant.stage === 'germination' && !isEnded;
    const elapsed = Math.max(
      0,
      Math.floor(((rootedMs ?? effectiveNowMs) - startMs) / MS_PER_DAY),
    );
    const endMs =
      rootedMs != null && rootedMs > startMs
        ? rootedMs
        : Math.max(effectiveNowMs, startMs + 7 * MS_PER_DAY);
    phases.push({
      stage: 'germination',
      label: 'Germ',
      status: isCurrent ? 'current' : 'completed',
      startMs,
      endMs: Math.max(startMs + MS_PER_DAY, endMs),
      elapsedDays: elapsed,
      targetDaysMin: null,
      targetDaysMax: null,
      isProjected: isCurrent && rootedMs == null,
    });
    cursorMs = Math.max(startMs + MS_PER_DAY, endMs);
  }

  // 2. Veg phase
  const vegStartMs = cursorMs;
  const inVeg = plant.stage === 'veg' && !isEnded;
  const pastVeg =
    plant.stage === 'flower' ||
    plant.stage === 'dry' ||
    plant.stage === 'cure' ||
    flippedMs != null ||
    harvestedMs != null;
  const vegFallbackDays = vegTarget ?? 28;

  if (pastVeg) {
    const vegEndMs = Math.max(vegStartMs + MS_PER_DAY, flippedMs ?? harvestedMs ?? effectiveNowMs);
    phases.push({
      stage: 'veg',
      label: 'Veg',
      status: 'completed',
      startMs: vegStartMs,
      endMs: vegEndMs,
      elapsedDays: Math.max(0, Math.floor((vegEndMs - vegStartMs) / MS_PER_DAY)),
      targetDaysMin: vegTarget,
      targetDaysMax: vegTarget,
      isProjected: false,
    });
    cursorMs = vegEndMs;
  } else if (inVeg) {
    const elapsed = Math.max(0, Math.floor((effectiveNowMs - vegStartMs) / MS_PER_DAY));
    const isMother = plant.role === 'mother';
    const vegEndMs = isMother
      ? Math.max(effectiveNowMs, vegStartMs + 14 * MS_PER_DAY)
      : Math.max(effectiveNowMs, vegStartMs + vegFallbackDays * MS_PER_DAY);

    if (!isMother && vegTarget != null) {
      const flipTargetMs = vegStartMs + vegTarget * MS_PER_DAY;
      targetFlipDateIso = new Date(flipTargetMs).toISOString();
      currentPhaseProgressPct = Math.min(100, Math.round((elapsed / vegTarget) * 100));
    }

    phases.push({
      stage: 'veg',
      label: 'Veg',
      status: 'current',
      startMs: vegStartMs,
      endMs: vegEndMs,
      elapsedDays: elapsed,
      targetDaysMin: isMother ? null : vegTarget,
      targetDaysMax: isMother ? null : vegTarget,
      isProjected: !isMother,
    });
    cursorMs = vegEndMs;
  } else if (!isEnded && plant.role !== 'mother') {
    const vegEndMs = vegStartMs + vegFallbackDays * MS_PER_DAY;
    if (vegTarget != null) {
      targetFlipDateIso = new Date(vegEndMs).toISOString();
    }
    phases.push({
      stage: 'veg',
      label: 'Veg',
      status: 'upcoming',
      startMs: vegStartMs,
      endMs: vegEndMs,
      elapsedDays: null,
      targetDaysMin: vegTarget,
      targetDaysMax: vegTarget,
      isProjected: true,
    });
    cursorMs = vegEndMs;
  }

  // 3. Flower phase (skip projection for dedicated mothers unless they were flipped)
  const includeFlower =
    plant.role !== 'mother' ||
    plant.stage === 'flower' ||
    plant.stage === 'dry' ||
    plant.stage === 'cure' ||
    flippedMs != null ||
    harvestedMs != null;

  if (includeFlower) {
    const flowerStartMs = flippedMs ?? cursorMs;
    const inFlower = plant.stage === 'flower' && !isEnded;
    const pastFlower = plant.stage === 'dry' || plant.stage === 'cure' || harvestedMs != null;
    const targetMax = flowerMax ?? flowerMin ?? 63;
    const targetMin = flowerMin ?? flowerMax ?? 63;

    if (pastFlower) {
      const flowerEndMs = Math.max(flowerStartMs + MS_PER_DAY, harvestedMs ?? effectiveNowMs);
      phases.push({
        stage: 'flower',
        label: 'Flower',
        status: 'completed',
        startMs: flowerStartMs,
        endMs: flowerEndMs,
        elapsedDays: Math.max(0, Math.round((flowerEndMs - flowerStartMs) / MS_PER_DAY)),
        targetDaysMin: flowerMin,
        targetDaysMax: flowerMax,
        isProjected: false,
      });
      cursorMs = flowerEndMs;
    } else if (inFlower) {
      const elapsed = Math.max(0, Math.round((effectiveNowMs - flowerStartMs) / MS_PER_DAY));
      const flowerEndMs = Math.max(effectiveNowMs, flowerStartMs + targetMax * MS_PER_DAY);

      if (flowerMin != null || flowerMax != null) {
        const minMs = flowerStartMs + targetMin * MS_PER_DAY;
        const maxMs = flowerStartMs + targetMax * MS_PER_DAY;
        const daysUntilMin = Math.ceil((minMs - nowMs) / MS_PER_DAY);
        const daysUntilMax = Math.ceil((maxMs - nowMs) / MS_PER_DAY);
        const inWindow = nowMs >= minMs && nowMs <= maxMs;
        const pastWindowDays = nowMs > maxMs ? Math.floor((nowMs - maxMs) / MS_PER_DAY) : 0;
        harvestWindow = {
          minDateIso: new Date(minMs).toISOString(),
          maxDateIso: new Date(maxMs).toISOString(),
          minMs,
          maxMs,
          daysUntilMin,
          daysUntilMax,
          inWindow,
          pastWindowDays,
          isEstimatedFromVeg: false,
        };
        currentPhaseProgressPct = Math.min(100, Math.round((elapsed / targetMax) * 100));
      }

      phases.push({
        stage: 'flower',
        label: 'Flower',
        status: 'current',
        startMs: flowerStartMs,
        endMs: flowerEndMs,
        elapsedDays: elapsed,
        targetDaysMin: flowerMin,
        targetDaysMax: flowerMax,
        isProjected: true,
      });
      cursorMs = flowerEndMs;
    } else if (!isEnded && (flowerMin != null || flowerMax != null)) {
      const minMs = flowerStartMs + targetMin * MS_PER_DAY;
      const maxMs = flowerStartMs + targetMax * MS_PER_DAY;
      harvestWindow = {
        minDateIso: new Date(minMs).toISOString(),
        maxDateIso: new Date(maxMs).toISOString(),
        minMs,
        maxMs,
        daysUntilMin: Math.ceil((minMs - nowMs) / MS_PER_DAY),
        daysUntilMax: Math.ceil((maxMs - nowMs) / MS_PER_DAY),
        inWindow: false,
        pastWindowDays: 0,
        isEstimatedFromVeg: true,
      };
      phases.push({
        stage: 'flower',
        label: 'Flower',
        status: 'upcoming',
        startMs: flowerStartMs,
        endMs: maxMs,
        elapsedDays: null,
        targetDaysMin: flowerMin,
        targetDaysMax: flowerMax,
        isProjected: true,
      });
      cursorMs = maxMs;
    }
  }

  // 4. Dry / Cure phase when reached
  if (plant.stage === 'dry' || plant.stage === 'cure') {
    const postStartMs = harvestedMs ?? cursorMs;
    const postEndMs = Math.max(nowMs, postStartMs + 14 * MS_PER_DAY);
    phases.push({
      stage: plant.stage,
      label: plant.stage === 'dry' ? 'Dry' : 'Cure',
      status: 'current',
      startMs: postStartMs,
      endMs: postEndMs,
      elapsedDays: Math.max(0, Math.floor((nowMs - postStartMs) / MS_PER_DAY)),
      targetDaysMin: null,
      targetDaysMax: null,
      isProjected: true,
    });
    cursorMs = postEndMs;
  }

  // Build human-readable headline
  const stageLabel = plant.stage.charAt(0).toUpperCase() + plant.stage.slice(1);
  let headline = `${stageLabel} · Day ${totalAgeDays}`;

  if (plant.status === 'culled') {
    headline = `Culled at Day ${totalAgeDays}`;
  } else if (plant.status === 'archived') {
    headline = `Archived · ${totalAgeDays}d lifecycle`;
  } else if (plant.stage === 'flower') {
    const flowerPhase = phases.find((p) => p.stage === 'flower');
    const fDay = flowerPhase?.elapsedDays ?? 0;
    if (harvestWindow) {
      const rangeStr = formatDayRange(flowerMin, flowerMax);
      if (harvestWindow.pastWindowDays > 0) {
        headline = `Flower Day ${fDay} · Harvestable (+${harvestWindow.pastWindowDays}d past ${rangeStr} guide)`;
      } else if (harvestWindow.inWindow) {
        headline = `Flower Day ${fDay} · Harvestable (${rangeStr} guide)`;
      } else {
        const remStr = formatDayRange(
          Math.max(0, harvestWindow.daysUntilMin),
          Math.max(0, harvestWindow.daysUntilMax),
        );
        headline = `Flower Day ${fDay} of ${rangeStr} · ${remStr} to harvest window`;
      }
    } else {
      headline = `Flower Day ${fDay}`;
    }
  } else if (plant.stage === 'veg') {
    const vegPhase = phases.find((p) => p.stage === 'veg');
    const vDay = vegPhase?.elapsedDays ?? totalAgeDays;
    if (plant.role === 'mother') {
      headline = `Mother in Veg · Day ${vDay}`;
    } else if (vegTarget != null) {
      const rem = vegTarget - vDay;
      headline =
        rem > 0
          ? `Veg Day ${vDay} of ${vegTarget}d target · ${rem}d to target flip`
          : `Veg Day ${vDay} · Ready to flip (${vegTarget}d target reached)`;
    } else {
      headline = `Veg Day ${vDay}`;
    }
  } else if (plant.stage === 'clone') {
    const clonePhase = phases.find((p) => p.stage === 'clone');
    const cDay = clonePhase?.elapsedDays ?? totalAgeDays;
    if (rootTarget != null) {
      const rem = rootTarget - cDay;
      headline =
        rem > 0
          ? `Clone Day ${cDay} of ${rootTarget}d rooting target · ~${rem}d left`
          : `Clone Day ${cDay} · Rooting target (${rootTarget}d) reached`;
    } else {
      headline = `Clone Day ${cDay}`;
    }
  } else if (plant.stage === 'dry' || plant.stage === 'cure') {
    const fDays = computeFloweringDays(plant, nowIso);
    headline =
      fDays != null ? `${stageLabel} · Flowered ${fDays}d` : `${stageLabel} · Day ${totalAgeDays}`;
  }

  const projectedEndMs = Math.max(
    startMs + 7 * MS_PER_DAY,
    effectiveNowMs,
    ...phases.map((p) => p.endMs),
  );

  return {
    cycleStartMs: startMs,
    nowMs: effectiveNowMs,
    projectedEndMs,
    totalAgeDays,
    phases,
    currentPhaseLabel: stageLabel,
    headline,
    currentPhaseProgressPct,
    harvestWindow,
    targetFlipDateIso,
    hasBreederTargets,
  };
}

export function normalizePhenoVerdict(raw: string | null | undefined): PhenoVerdict {
  if (raw === 'keeper' || raw === 'mother') return 'keeper';
  if (raw === 'cull') return 'cull';
  return 'evaluating';
}

export interface LineageFamilyGroup {
  id: string;
  cultivarId: string;
  cultivarName: string;
  phenotypeId: string;
  phenotypeCode: string;
  phenotypeVerdict: PhenoVerdict;
  roots: LineageTreeNode[];
  totalCount: number;
  minGeneration: number;
  maxGeneration: number;
  motherCount: number;
  hasArchivedAncestor: boolean;
}

export interface PlantsLineageGroups {
  families: LineageFamilyGroup[];
  standalone: PlantSummary[];
}

export function groupPlantsByLineage(plants: PlantSummary[]): PlantsLineageGroups {
  const byPhenotype = new Map<string, PlantSummary[]>();
  for (const plant of plants) {
    const list = byPhenotype.get(plant.phenotypeId) ?? [];
    list.push(plant);
    byPhenotype.set(plant.phenotypeId, list);
  }

  const families: LineageFamilyGroup[] = [];
  const standalone: PlantSummary[] = [];

  for (const groupPlants of byPhenotype.values()) {
    if (groupPlants.length < 2) {
      standalone.push(groupPlants[0]!);
      continue;
    }

    const roots = buildLineageTree(groupPlants);
    const sample = groupPlants[0]!;
    let minGeneration = sample.generation;
    let maxGeneration = sample.generation;
    let motherCount = 0;

    for (const p of groupPlants) {
      if (p.generation < minGeneration) minGeneration = p.generation;
      if (p.generation > maxGeneration) maxGeneration = p.generation;
      if (p.role === 'mother') motherCount += 1;
    }

    const hasArchivedAncestor = roots.some((node) => node.plant.parentInstanceId !== null);

    families.push({
      id: sample.phenotypeId,
      cultivarId: sample.cultivarId,
      cultivarName: sample.cultivarName,
      phenotypeId: sample.phenotypeId,
      phenotypeCode: sample.phenotypeCode,
      phenotypeVerdict: normalizePhenoVerdict(sample.phenotypeVerdict),
      roots,
      totalCount: groupPlants.length,
      minGeneration,
      maxGeneration,
      motherCount,
      hasArchivedAncestor,
    });
  }

  families.sort((a, b) => {
    if (a.motherCount > 0 !== b.motherCount > 0) {
      return a.motherCount > 0 ? -1 : 1;
    }
    const cultDiff = a.cultivarName.localeCompare(b.cultivarName);
    if (cultDiff !== 0) return cultDiff;
    return a.phenotypeCode.localeCompare(b.phenotypeCode);
  });

  return { families, standalone };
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
