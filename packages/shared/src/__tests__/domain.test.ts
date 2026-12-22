import { describe, expect, it } from 'vitest';
import {
  batchCreatePhenotypesSchema,
  buildLineageTree,
  cleanGeneticProfile,
  computeDaysToRoot,
  computeFloweringDays,
  computePhenotypeRollup,
  deriveStageMilestones,
  formatPhenoCode,
  formatTagCode,
  parseTagCodeFromScan,
  resolveInheritedGeneticProfile,
  suggestNextPhenoCode,
  suggestNextPhenoNumber,
  suggestPhenoPrefix,
  tagCodeSchema,
  takeClonesInputSchema,
  upsertPhenoEvaluationSchema,
  zoneBatchEventInputSchema,
  type Cultivar,
  type PhenoEvaluation,
  type Phenotype,
  type PlantInstance,
  type PlantPhoto,
  type PlantSummary,
} from '../index.js';

function makePlantSummary(overrides: Partial<PlantSummary> = {}): PlantSummary {
  return {
    id: 'plant-1',
    phenotypeId: 'pheno-1',
    zoneId: 'zone-1',
    runId: 'run-1',
    parentInstanceId: null,
    displayName: 'Blue Dream #4',
    originType: 'seed',
    generation: 0,
    sex: 'female',
    role: 'mother',
    stage: 'veg',
    status: 'active',
    notes: null,
    startedAt: '2026-01-01T00:00:00.000Z',
    rootedAt: null,
    flippedAt: null,
    harvestedAt: null,
    endedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    cultivarId: 'cult-1',
    cultivarName: 'Blue Dream F2',
    phenotypeCode: 'BD-04',
    phenotypeVerdict: 'evaluating',
    zoneName: 'Veg Tent',
    spaceId: 'space-1',
    spaceName: 'Indoor Grow',
    runName: 'Winter 2026',
    activeTagCode: 'TAG-004',
    ...overrides,
  };
}

describe('QR tag helpers', () => {
  it('formats sequential tag codes cleanly', () => {
    expect(formatTagCode('tag-', 1, 3)).toBe('TAG-001');
    expect(formatTagCode('GG-', 42, 4)).toBe('GG-0042');
  });

  it('parses tag codes from full URLs, paths, and bare strings', () => {
    expect(parseTagCodeFromScan('https://gg.home.example/t/tag-012')).toBe('TAG-012');
    expect(parseTagCodeFromScan('https://gg.home.example/t/TAG-012/?src=qr#top')).toBe('TAG-012');
    expect(parseTagCodeFromScan('/t/bd_04')).toBe('BD_04');
    expect(parseTagCodeFromScan('  tag-099  ')).toBe('TAG-099');
    expect(parseTagCodeFromScan('https://example.com/other/path')).toBeNull();
    expect(parseTagCodeFromScan('')).toBeNull();
  });

  it('normalizes tagCodeSchema to uppercase', () => {
    expect(tagCodeSchema.parse('  tag-007 ')).toBe('TAG-007');
    expect(() => tagCodeSchema.parse('bad tag!')).toThrow();
  });
});

describe('stage milestones and duration math', () => {
  it('stamps rootedAt when clone transitions to veg without overwriting', () => {
    const clone: Pick<
      PlantInstance,
      'originType' | 'stage' | 'status' | 'rootedAt' | 'flippedAt' | 'harvestedAt'
    > = {
      originType: 'clone',
      stage: 'clone',
      status: 'active',
      rootedAt: null,
      flippedAt: null,
      harvestedAt: null,
    };

    expect(deriveStageMilestones(clone, 'veg', '2026-01-12T10:00:00.000Z')).toEqual({
      rootedAt: '2026-01-12T10:00:00.000Z',
    });

    // Does not overwrite existing rootedAt
    expect(
      deriveStageMilestones(
        { ...clone, rootedAt: '2026-01-10T10:00:00.000Z' },
        'veg',
        '2026-01-15T10:00:00.000Z',
      ),
    ).toEqual({});
  });

  it('stamps flippedAt on flower and harvestedAt + status on dry/cure', () => {
    const vegPlant = makePlantSummary({ stage: 'veg', status: 'active' });
    const flipUpdates = deriveStageMilestones(vegPlant, 'flower', '2026-02-01T00:00:00.000Z');
    expect(flipUpdates).toEqual({ flippedAt: '2026-02-01T00:00:00.000Z' });

    const flowerPlant = makePlantSummary({
      stage: 'flower',
      status: 'active',
      flippedAt: '2026-02-01T00:00:00.000Z',
    });
    const dryUpdates = deriveStageMilestones(flowerPlant, 'dry', '2026-04-05T00:00:00.000Z');
    expect(dryUpdates).toEqual({
      harvestedAt: '2026-04-05T00:00:00.000Z',
      status: 'harvested',
    });
  });

  it('computes days to root and flowering days accurately', () => {
    expect(
      computeDaysToRoot({
        startedAt: '2026-01-01T00:00:00.000Z',
        rootedAt: '2026-01-13T00:00:00.000Z',
      }),
    ).toBe(12);

    expect(
      computeFloweringDays(
        {
          flippedAt: '2026-02-01T00:00:00.000Z',
          harvestedAt: null,
        },
        '2026-03-07T00:00:00.000Z',
      ),
    ).toBe(34);

    expect(
      computeFloweringDays({
        flippedAt: '2026-02-01T00:00:00.000Z',
        harvestedAt: '2026-04-05T00:00:00.000Z',
      }),
    ).toBe(63);
  });
});

describe('lineage tree and phenotype rollup', () => {
  it('builds a multi-generation lineage tree safely', () => {
    const seed = makePlantSummary({ id: 'seed-0', generation: 0, displayName: 'BD-04 Seed' });
    const clone1 = makePlantSummary({
      id: 'clone-1',
      parentInstanceId: 'seed-0',
      originType: 'clone',
      generation: 1,
      displayName: 'BD-04 C1',
    });
    const clone2 = makePlantSummary({
      id: 'clone-2',
      parentInstanceId: 'clone-1',
      originType: 'clone',
      generation: 2,
      displayName: 'BD-04 C1-A',
    });

    const tree = buildLineageTree([clone2, seed, clone1]);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.plant.id).toBe('seed-0');
    expect(tree[0]?.children[0]?.plant.id).toBe('clone-1');
    expect(tree[0]?.children[0]?.children[0]?.plant.id).toBe('clone-2');
  });

  it('rolls up evaluations, yields, durations, aroma tags, and thumbnails across clones', () => {
    const cultivar: Cultivar = {
      id: 'cult-1',
      name: 'Blue Dream F2',
      breeder: 'Home Breeder',
      lineageNotes: 'Blueberry x Haze',
      notes: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const phenotype: Phenotype = {
      id: 'pheno-1',
      cultivarId: 'cult-1',
      code: 'BD-04',
      verdict: 'keeper',
      notes: 'Standout berry gas pheno',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const seed = makePlantSummary({
      id: 'seed-0',
      originType: 'seed',
      generation: 0,
      status: 'active',
    });
    const cloneHarvested = makePlantSummary({
      id: 'clone-1',
      parentInstanceId: 'seed-0',
      originType: 'clone',
      generation: 1,
      status: 'harvested',
      startedAt: '2026-01-01T00:00:00.000Z',
      rootedAt: '2026-01-11T00:00:00.000Z',
      flippedAt: '2026-02-01T00:00:00.000Z',
      harvestedAt: '2026-04-05T00:00:00.000Z',
    });
    const cloneActiveFlower = makePlantSummary({
      id: 'clone-2',
      parentInstanceId: 'seed-0',
      originType: 'clone',
      generation: 1,
      status: 'active',
      startedAt: '2026-03-01T00:00:00.000Z',
      rootedAt: '2026-03-13T00:00:00.000Z',
      flippedAt: '2026-04-10T00:00:00.000Z',
      harvestedAt: null,
    });

    const evals: PhenoEvaluation[] = [
      {
        id: 'eval-1',
        plantInstanceId: 'clone-1',
        rootingSpeed: 5,
        vigor: 4,
        structureStretch: 4,
        pestMoldResistance: 5,
        dryYieldGrams: 112.5,
        trichomesBagAppeal: 5,
        aromaScore: 5,
        aromaTags: ['Berry', 'Gas/Fuel'],
        smokeEffect: 5,
        notes: 'Frosty and loud',
        evaluatedAt: '2026-04-20T00:00:00.000Z',
        updatedAt: '2026-04-20T00:00:00.000Z',
      },
      {
        id: 'eval-2',
        plantInstanceId: 'clone-2',
        rootingSpeed: 4,
        vigor: 5,
        structureStretch: null,
        pestMoldResistance: null,
        dryYieldGrams: null,
        trichomesBagAppeal: null,
        aromaScore: null,
        aromaTags: ['Berry', 'Pine'],
        smokeEffect: null,
        notes: null,
        evaluatedAt: '2026-04-25T00:00:00.000Z',
        updatedAt: '2026-04-25T00:00:00.000Z',
      },
    ];

    const photos: PlantPhoto[] = [
      {
        id: 'photo-old',
        plantInstanceId: 'clone-1',
        plantEventId: null,
        caption: 'Week 5',
        mimeType: 'image/webp',
        width: 1200,
        height: 1600,
        sizeBytes: 120000,
        url: '/api/photos/photo-old/file',
        capturedAt: '2026-03-10T00:00:00.000Z',
        createdAt: '2026-03-10T00:00:00.000Z',
      },
      {
        id: 'photo-new',
        plantInstanceId: 'clone-1',
        plantEventId: null,
        caption: 'Cured nug',
        mimeType: 'image/webp',
        width: 1200,
        height: 1600,
        sizeBytes: 140000,
        url: '/api/photos/photo-new/file',
        capturedAt: '2026-04-20T00:00:00.000Z',
        createdAt: '2026-04-20T00:00:00.000Z',
      },
    ];

    const rollup = computePhenotypeRollup(
      phenotype,
      cultivar,
      [seed, cloneHarvested, cloneActiveFlower],
      evals,
      photos,
    );

    expect(rollup.instanceCount).toBe(3);
    expect(rollup.activeCount).toBe(2);
    expect(rollup.harvestedCount).toBe(1);
    expect(rollup.avgRootingSpeed).toBe(4.5);
    expect(rollup.avgVigor).toBe(4.5);
    expect(rollup.totalDryYieldGrams).toBe(112.5);
    expect(rollup.avgDaysToRoot).toBe(11);
    expect(rollup.avgFloweringDays).toBe(63);
    expect(rollup.aromaTags).toEqual(['Berry', 'Gas/Fuel', 'Pine']);
    expect(rollup.thumbnailUrl).toBe('/api/photos/photo-new/file');
  });
});

describe('input schema constraints', () => {
  it('validates takeClones and zoneBatchEvent payloads', () => {
    expect(
      takeClonesInputSchema.parse({
        count: 4,
        zoneId: 'zone-dome',
      }).role,
    ).toBe('hunt');

    expect(() =>
      zoneBatchEventInputSchema.parse({
        zoneId: 'zone-flower',
        eventType: 'water',
        plantInstanceIds: [],
      }),
    ).toThrow();

    expect(
      upsertPhenoEvaluationSchema.parse({
        vigor: 5,
        aromaTags: ['Citrus', 'Pine'],
      }).vigor,
    ).toBe(5);

    expect(() =>
      upsertPhenoEvaluationSchema.parse({
        vigor: 6,
      }),
    ).toThrow();
  });

  it('validates batchCreatePhenotypesSchema bounds and defaults', () => {
    const parsed = batchCreatePhenotypesSchema.parse({
      cultivarId: 'cult-1',
      prefix: 'BD-',
      count: 10,
    });
    expect(parsed.startNumber).toBe(1);
    expect(parsed.padLength).toBe(2);
    expect(parsed.verdict).toBe('evaluating');

    expect(() =>
      batchCreatePhenotypesSchema.parse({
        cultivarId: 'cult-1',
        prefix: 'BD-',
        count: 51,
      }),
    ).toThrow();
  });
});

describe('phenotype code suggestion helpers', () => {
  it('formats sequential phenotype codes cleanly', () => {
    expect(formatPhenoCode('BD-', 1, 2)).toBe('BD-01');
    expect(formatPhenoCode('BD-', 10, 2)).toBe('BD-10');
    expect(formatPhenoCode('#', 3, 2)).toBe('#03');
  });

  it('suggests prefix from existing cultivar codes or cultivar name initials', () => {
    expect(suggestPhenoPrefix('Blue Dream F2', ['BD-01', 'BD-04'])).toBe('BD-');
    expect(suggestPhenoPrefix('Blue Dream F2', [])).toBe('BD-');
    expect(suggestPhenoPrefix('Northern Lights', [])).toBe('NL-');
    expect(suggestPhenoPrefix('Gelato', [])).toBe('GEL-');
  });

  it('computes the next sequential phenotype number and code', () => {
    expect(suggestNextPhenoNumber('BD-', ['BD-01', 'BD-04', 'BD-02'])).toBe(5);
    expect(suggestNextPhenoNumber('BD-', [])).toBe(1);
    expect(suggestNextPhenoCode('BD-04', ['BD-01', 'BD-04'])).toBe('BD-05');
    expect(suggestNextPhenoCode('PURPLE', ['PURPLE'])).toBe('PURPLE-02');
  });
});

describe('GeneticProfile cascading lineage inheritance', () => {
  it('cleans empty strings, nulls, and duplicate aroma tags', () => {
    expect(cleanGeneticProfile(null)).toBeNull();
    expect(cleanGeneticProfile({ thcRange: '   ', expectedAromas: [] })).toBeNull();
    expect(
      cleanGeneticProfile({
        seedType: 'feminized',
        thcRange: ' 20–24% ',
        cbdRange: '',
        expectedAromas: ['Berry', ' Pine ', 'Berry'],
      }),
    ).toEqual({
      seedType: 'feminized',
      thcRange: '20–24%',
      expectedAromas: ['Berry', 'Pine'],
    });
  });

  it('inherits from cultivar -> phenotype -> ancestor mother -> child clone with source tracking', () => {
    const resolved = resolveInheritedGeneticProfile([
      {
        source: 'cultivar',
        profile: {
          seedType: 'feminized',
          geneticLean: 'sativa_dominant',
          floweringDaysMin: 63,
          floweringDaysMax: 70,
          stretchLevel: 'medium',
          thcRange: '20–24%',
        },
      },
      {
        source: 'phenotype',
        profile: {
          floweringDaysMin: 58,
          floweringDaysMax: 63,
        },
      },
      {
        source: 'ancestor',
        profile: {
          rootingDaysTarget: 9,
        },
      },
      {
        source: 'plant',
        profile: {
          stretchLevel: 'low',
        },
      },
    ]);

    expect(resolved.effective).toEqual({
      seedType: 'feminized',
      geneticLean: 'sativa_dominant',
      floweringDaysMin: 58,
      floweringDaysMax: 63,
      rootingDaysTarget: 9,
      stretchLevel: 'low',
      thcRange: '20–24%',
    });

    expect(resolved.sources).toEqual({
      seedType: 'cultivar',
      geneticLean: 'cultivar',
      floweringDaysMin: 'phenotype',
      floweringDaysMax: 'phenotype',
      rootingDaysTarget: 'ancestor',
      stretchLevel: 'plant',
      thcRange: 'cultivar',
    });
  });
});
