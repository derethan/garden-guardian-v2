import type { PlantSummary } from '@gg/shared';

export type PlantsViewMode = 'cards' | 'compact';
export type PlantsGroupMode = 'lineage' | 'flat';

export type PlantQuickCategory =
  | 'all'
  | 'mothers'
  | 'production'
  | 'hunt'
  | 'clones'
  | 'backups';

export const PLANTS_VIEW_STORAGE_KEY = 'gg_v2_plants_view';
export const PLANTS_GROUP_STORAGE_KEY = 'gg_v2_plants_group_mode';

export const PLANT_QUICK_CATEGORIES: ReadonlyArray<{
  key: PlantQuickCategory;
  label: string;
}> = [
  { key: 'all', label: 'All' },
  { key: 'mothers', label: 'Mothers' },
  { key: 'production', label: 'Production' },
  { key: 'hunt', label: 'Pheno Hunt' },
  { key: 'clones', label: 'Clones' },
  { key: 'backups', label: 'Backups' },
];

export function isValidPlantCategory(value: string | null): value is PlantQuickCategory {
  return PLANT_QUICK_CATEGORIES.some((c) => c.key === value);
}

export function readStoredPlantsView(
  storage?: Pick<Storage, 'getItem'> | null,
): PlantsViewMode {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    const raw = store?.getItem(PLANTS_VIEW_STORAGE_KEY);
    return raw === 'compact' || raw === 'cards' ? raw : 'cards';
  } catch {
    return 'cards';
  }
}

export function writeStoredPlantsView(
  mode: PlantsViewMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    store?.setItem(PLANTS_VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function readStoredPlantsGroupMode(
  storage?: Pick<Storage, 'getItem'> | null,
): PlantsGroupMode {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    const raw = store?.getItem(PLANTS_GROUP_STORAGE_KEY);
    return raw === 'flat' || raw === 'lineage' ? raw : 'lineage';
  } catch {
    return 'lineage';
  }
}

export function writeStoredPlantsGroupMode(
  mode: PlantsGroupMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage === undefined ? window.localStorage : storage;
    store?.setItem(PLANTS_GROUP_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function matchesPlantCategory(
  plant: Pick<PlantSummary, 'role' | 'originType' | 'stage'>,
  category: PlantQuickCategory,
): boolean {
  switch (category) {
    case 'all':
      return true;
    case 'mothers':
      return plant.role === 'mother';
    case 'production':
      return plant.role === 'production';
    case 'hunt':
      return plant.role === 'hunt';
    case 'clones':
      return plant.originType === 'clone' || plant.stage === 'clone';
    case 'backups':
      return plant.role === 'backup';
  }
}

export function countPlantsByCategory(
  plants: ReadonlyArray<Pick<PlantSummary, 'role' | 'originType' | 'stage'>>,
): Record<PlantQuickCategory, number> {
  const counts: Record<PlantQuickCategory, number> = {
    all: plants.length,
    mothers: 0,
    production: 0,
    hunt: 0,
    clones: 0,
    backups: 0,
  };

  for (const plant of plants) {
    if (plant.role === 'mother') counts.mothers += 1;
    if (plant.role === 'production') counts.production += 1;
    if (plant.role === 'hunt') counts.hunt += 1;
    if (plant.originType === 'clone' || plant.stage === 'clone') counts.clones += 1;
    if (plant.role === 'backup') counts.backups += 1;
  }

  return counts;
}
