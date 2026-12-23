import { describe, expect, it } from 'vitest';
import {
  PLANTS_GROUP_STORAGE_KEY,
  PLANTS_VIEW_STORAGE_KEY,
  countPlantsByCategory,
  isValidPlantCategory,
  matchesPlantCategory,
  readStoredPlantsGroupMode,
  readStoredPlantsView,
  writeStoredPlantsGroupMode,
  writeStoredPlantsView,
} from '../plantsViewPrefs';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('plantsViewPrefs helpers', () => {
  it('reads and persists per-device plants view mode safely', () => {
    const store = createMemoryStorage();
    expect(readStoredPlantsView(store)).toBe('cards');

    writeStoredPlantsView('compact', store);
    expect(store.getItem(PLANTS_VIEW_STORAGE_KEY)).toBe('compact');
    expect(readStoredPlantsView(store)).toBe('compact');

    writeStoredPlantsView('cards', store);
    expect(readStoredPlantsView(store)).toBe('cards');

    // Invalid stored values fall back to cards
    expect(
      readStoredPlantsView(createMemoryStorage({ [PLANTS_VIEW_STORAGE_KEY]: 'table' })),
    ).toBe('cards');
  });

  it('handles storage exceptions gracefully', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(readStoredPlantsView(throwing)).toBe('cards');
    expect(() => writeStoredPlantsView('compact', throwing)).not.toThrow();
    expect(readStoredPlantsGroupMode(throwing)).toBe('lineage');
    expect(() => writeStoredPlantsGroupMode('flat', throwing)).not.toThrow();
  });

  it('reads and persists per-device plants group mode safely', () => {
    const store = createMemoryStorage();
    expect(readStoredPlantsGroupMode(store)).toBe('lineage');

    writeStoredPlantsGroupMode('flat', store);
    expect(store.getItem(PLANTS_GROUP_STORAGE_KEY)).toBe('flat');
    expect(readStoredPlantsGroupMode(store)).toBe('flat');

    writeStoredPlantsGroupMode('lineage', store);
    expect(readStoredPlantsGroupMode(store)).toBe('lineage');

    expect(
      readStoredPlantsGroupMode(createMemoryStorage({ [PLANTS_GROUP_STORAGE_KEY]: 'invalid' })),
    ).toBe('lineage');
  });

  it('validates quick category keys', () => {
    expect(isValidPlantCategory('all')).toBe(true);
    expect(isValidPlantCategory('mothers')).toBe(true);
    expect(isValidPlantCategory('production')).toBe(true);
    expect(isValidPlantCategory('hunt')).toBe(true);
    expect(isValidPlantCategory('clones')).toBe(true);
    expect(isValidPlantCategory('backups')).toBe(true);
    expect(isValidPlantCategory('unknown')).toBe(false);
    expect(isValidPlantCategory(null)).toBe(false);
  });

  it('filters and counts plants accurately across quick categories', () => {
    const sample = [
      { role: 'mother' as const, originType: 'seed' as const, stage: 'veg' as const },
      { role: 'production' as const, originType: 'clone' as const, stage: 'flower' as const },
      { role: 'backup' as const, originType: 'clone' as const, stage: 'clone' as const },
      { role: 'hunt' as const, originType: 'seed' as const, stage: 'flower' as const },
      { role: 'hunt' as const, originType: 'seed' as const, stage: 'veg' as const },
    ];

    expect(countPlantsByCategory(sample)).toEqual({
      all: 5,
      mothers: 1,
      production: 1,
      hunt: 2,
      clones: 2,
      backups: 1,
    });

    expect(sample.filter((p) => matchesPlantCategory(p, 'mothers'))).toHaveLength(1);
    expect(sample.filter((p) => matchesPlantCategory(p, 'clones'))).toHaveLength(2);
    expect(sample.filter((p) => matchesPlantCategory(p, 'production'))).toHaveLength(1);
    expect(sample.filter((p) => matchesPlantCategory(p, 'hunt'))).toHaveLength(2);
    expect(sample.filter((p) => matchesPlantCategory(p, 'backups'))).toHaveLength(1);
    expect(sample.filter((p) => matchesPlantCategory(p, 'all'))).toHaveLength(5);
  });
});
