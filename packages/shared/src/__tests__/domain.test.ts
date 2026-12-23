import { describe, expect, it } from 'vitest';
import {
  batchCreatePhenotypesSchema,
  buildLineageTree,
  cleanGeneticProfile,
  computeDaysToRoot,
  computeFloweringDays,
  computeGrowthProjection,
  computePhenotypeRollup,
  deriveStageMilestones,
  formatPhenoCode,
  formatTagCode,
  groupPlantsByLineage,
  normalizePhenoVerdict,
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

describe('computeGrowthProjection', () => {
  it('computes active flowering progress and target harvest window from breeder baselines', () => {
    const plant = makePlantSummary({
      originType: 'clone',
      role: 'production',
      stage: 'flower',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
      rootedAt: '2026-01-11T00:00:00.000Z',
      flippedAt: '2026-02-01T00:00:00.000Z',
      effectiveGeneticProfile: {
        rootingDaysTarget: 10,
        vegDaysTarget: 21,
        floweringDaysMin: 58,
        floweringDaysMax: 63,
      },
    });

    const proj = computeGrowthProjection(plant, '2026-03-07T00:00:00.000Z');
    expect(proj.hasBreederTargets).toBe(true);
    expect(proj.currentPhaseLabel).toBe('Flower');
    expect(proj.phases.map((p) => `${p.stage}:${p.status}`)).toEqual([
      'clone:completed',
      'veg:completed',
      'flower:current',
    ]);
    expect(proj.phases[2]?.elapsedDays).toBe(34);
    expect(proj.currentPhaseProgressPct).toBe(54); // Math.round(34 / 63 * 100)
    expect(proj.harvestWindow).not.toBeNull();
    expect(proj.harvestWindow?.inWindow).toBe(false);
    expect(proj.harvestWindow?.pastWindowDays).toBe(0);
    expect(proj.harvestWindow?.daysUntilMin).toBe(24);
    expect(proj.harvestWindow?.daysUntilMax).toBe(29);
    expect(proj.harvestWindow?.isEstimatedFromVeg).toBe(false);
    expect(proj.headline).toContain('Flower Day 34 of 58–63d');
  });

  it('detects when a flowering plant is inside or past its target harvest window', () => {
    const plant = makePlantSummary({
      originType: 'seed',
      role: 'production',
      stage: 'flower',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
      flippedAt: '2026-02-01T00:00:00.000Z',
      effectiveGeneticProfile: {
        floweringDaysMin: 58,
        floweringDaysMax: 63,
      },
    });

    // Day 60 -> inside 58-63d window
    const inWin = computeGrowthProjection(plant, '2026-04-02T00:00:00.000Z');
    expect(inWin.harvestWindow?.inWindow).toBe(true);
    expect(inWin.harvestWindow?.pastWindowDays).toBe(0);
    expect(inWin.headline).toContain('Harvestable (58–63d guide)');

    // Day 66 -> 3 days past 63d max
    const pastWin = computeGrowthProjection(plant, '2026-04-08T00:00:00.000Z');
    expect(pastWin.harvestWindow?.inWindow).toBe(false);
    expect(pastWin.harvestWindow?.pastWindowDays).toBe(3);
    expect(pastWin.headline).toContain('Harvestable (+3d past 58–63d guide)');
  });

  it('includes a completed Germ phase for seed plants when rootedAt is recorded', () => {
    const seedWithRooted = makePlantSummary({
      originType: 'seed',
      role: 'hunt',
      stage: 'flower',
      status: 'active',
      startedAt: '2026-07-02T12:00:00.000Z',
      rootedAt: '2026-07-10T12:00:00.000Z',
      flippedAt: '2026-10-01T12:00:00.000Z',
      effectiveGeneticProfile: {
        floweringDaysMin: 49,
        floweringDaysMax: 63,
      },
    });

    const proj = computeGrowthProjection(seedWithRooted, '2026-12-21T12:00:00.000Z');
    expect(proj.phases.map((p) => `${p.stage}:${p.status}`)).toEqual([
      'germination:completed',
      'veg:completed',
      'flower:current',
    ]);
    expect(proj.phases[0]?.elapsedDays).toBe(8);
    expect(proj.phases[1]?.elapsedDays).toBe(83);
  });

  it('projects target flip date and estimated downstream harvest window for vegging plants', () => {
    const plant = makePlantSummary({
      originType: 'seed',
      role: 'production',
      stage: 'veg',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
      effectiveGeneticProfile: {
        vegDaysTarget: 28,
        floweringDaysMin: 60,
        floweringDaysMax: 65,
      },
    });

    const proj = computeGrowthProjection(plant, '2026-01-15T00:00:00.000Z');
    expect(proj.targetFlipDateIso).toBe('2026-01-29T00:00:00.000Z');
    expect(proj.currentPhaseProgressPct).toBe(50);
    expect(proj.harvestWindow?.isEstimatedFromVeg).toBe(true);
    expect(proj.phases.map((p) => `${p.stage}:${p.status}`)).toEqual([
      'veg:current',
      'flower:upcoming',
    ]);
    expect(proj.headline).toContain('Veg Day 14 of 28d target');
  });

  it('tracks rooting clone progress against rootingDaysTarget', () => {
    const clone = makePlantSummary({
      originType: 'clone',
      role: 'hunt',
      stage: 'clone',
      status: 'active',
      startedAt: '2026-03-01T00:00:00.000Z',
      effectiveGeneticProfile: {
        rootingDaysTarget: 10,
      },
    });

    const proj = computeGrowthProjection(clone, '2026-03-07T00:00:00.000Z');
    expect(proj.currentPhaseProgressPct).toBe(60);
    expect(proj.headline).toContain('Clone Day 6 of 10d rooting target');
  });

  it('handles dedicated mothers and plants without breeder targets gracefully', () => {
    const mother = makePlantSummary({
      originType: 'seed',
      role: 'mother',
      stage: 'veg',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
      effectiveGeneticProfile: {
        vegDaysTarget: 28,
        floweringDaysMin: 60,
        floweringDaysMax: 65,
      },
    });

    const motherProj = computeGrowthProjection(mother, '2026-02-20T00:00:00.000Z');
    expect(motherProj.targetFlipDateIso).toBeNull();
    expect(motherProj.harvestWindow).toBeNull();
    expect(motherProj.phases.map((p) => p.stage)).toEqual(['veg']);
    expect(motherProj.headline).toBe('Mother in Veg · Day 50');

    const noTargets = makePlantSummary({
      originType: 'seed',
      role: 'production',
      stage: 'flower',
      status: 'active',
      startedAt: '2026-01-01T00:00:00.000Z',
      flippedAt: '2026-02-01T00:00:00.000Z',
      effectiveGeneticProfile: null,
    });
    const noTargetProj = computeGrowthProjection(noTargets, '2026-02-21T00:00:00.000Z');
    expect(noTargetProj.hasBreederTargets).toBe(false);
    expect(noTargetProj.harvestWindow).toBeNull();
    expect(noTargetProj.headline).toBe('Flower Day 20');
  });
});

describe('normalizePhenoVerdict and groupPlantsByLineage', () => {
  it('normalizes legacy mother verdict to keeper and unknown values to evaluating', () => {
    expect(normalizePhenoVerdict('mother')).toBe('keeper');
    expect(normalizePhenoVerdict('keeper')).toBe('keeper');
    expect(normalizePhenoVerdict('cull')).toBe('cull');
    expect(normalizePhenoVerdict('evaluating')).toBe('evaluating');
    expect(normalizePhenoVerdict('unknown')).toBe('evaluating');
    expect(normalizePhenoVerdict(null)).toBe('evaluating');
  });

  it('groups multi-generation relatives into families and separates standalone plants', () => {
    const mother = makePlantSummary({
      id: 'mom-1',
      phenotypeId: 'pheno-ww',
      cultivarName: 'WW x BB',
      phenotypeCode: 'WWB-01',
      phenotypeVerdict: 'keeper',
      parentInstanceId: 'seed-0',
      originType: 'clone',
      generation: 1,
      role: 'mother',
      displayName: 'WWB-01 Mother',
    });
    const clone1 = makePlantSummary({
      id: 'clone-1',
      phenotypeId: 'pheno-ww',
      cultivarName: 'WW x BB',
      phenotypeCode: 'WWB-01',
      phenotypeVerdict: 'keeper',
      parentInstanceId: 'mom-1',
      originType: 'clone',
      generation: 2,
      role: 'production',
      displayName: 'WWB-01 Cut #1',
    });
    const clone2 = makePlantSummary({
      id: 'clone-2',
      phenotypeId: 'pheno-ww',
      cultivarName: 'WW x BB',
      phenotypeCode: 'WWB-01',
      phenotypeVerdict: 'keeper',
      parentInstanceId: 'mom-1',
      originType: 'clone',
      generation: 2,
      role: 'production',
      displayName: 'WWB-01 Cut #2',
    });
    const solo = makePlantSummary({
      id: 'solo-1',
      phenotypeId: 'pheno-solo',
      cultivarName: 'Solo Strain',
      phenotypeCode: 'SOL-01',
      parentInstanceId: null,
      generation: 0,
      role: 'hunt',
      displayName: 'Solo Seed #1',
    });

    const grouped = groupPlantsByLineage([clone2, solo, mother, clone1]);
    expect(grouped.standalone.map((p) => p.id)).toEqual(['solo-1']);
    expect(grouped.families).toHaveLength(1);

    const fam = grouped.families[0]!;
    expect(fam.phenotypeCode).toBe('WWB-01');
    expect(fam.totalCount).toBe(3);
    expect(fam.minGeneration).toBe(1);
    expect(fam.maxGeneration).toBe(2);
    expect(fam.motherCount).toBe(1);
    expect(fam.hasArchivedAncestor).toBe(true);
    expect(fam.roots).toHaveLength(1);
    expect(fam.roots[0]!.plant.id).toBe('mom-1');
    expect(fam.roots[0]!.children.map((c) => c.plant.id)).toEqual(['clone-1', 'clone-2']);
  });
});
