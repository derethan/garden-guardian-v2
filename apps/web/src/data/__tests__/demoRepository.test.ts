import { describe, expect, it } from 'vitest';
import { RepositoryError } from '../apiRepository';
import { DemoRepository } from '../demoRepository';

describe('DemoRepository parity & dual datasets', () => {
  it('switches cleanly between Cannabis Pheno Hunt and Heirloom Botanical datasets and resets', async () => {
    const repo = new DemoRepository('cannabis');
    const cannabisCultivars = await repo.listCultivars();
    expect(cannabisCultivars.some((c) => c.name.includes('Blue Dream'))).toBe(true);

    repo.setDataset('botanical');
    const botanicalCultivars = await repo.listCultivars();
    expect(botanicalCultivars.some((c) => c.name.includes('Sugar Rush'))).toBe(true);

    await repo.createCultivar({ name: 'Temporary Cultivar' });
    expect((await repo.listCultivars()).some((c) => c.name === 'Temporary Cultivar')).toBe(true);

    repo.reset();
    expect((await repo.listCultivars()).some((c) => c.name === 'Temporary Cultivar')).toBe(false);
  });

  it('enforces clone lineage, parent delete guard, QR reassignment history, and batch feed', async () => {
    const repo = new DemoRepository('cannabis');
    repo.reset();

    const plants = await repo.listPlants({ status: 'active' });
    const mother = plants.find((p) => p.role === 'mother')!;
    const zones = await repo.listZones();
    const dome = zones.find((z) => z.name === 'Clone Dome')!;

    // Take 2 clones -> Gen + 1
    const cloneResult = await repo.takeClones(mother.id, {
      count: 2,
      zoneId: dome.id,
      role: 'hunt',
    });
    expect(cloneResult.clones).toHaveLength(2);
    expect(cloneResult.clones[0]!.generation).toBe(mother.generation + 1);
    expect(cloneResult.parentEvent.eventType).toBe('clone_taken');

    // Deleting parent with clones throws LINEAGE_PROTECTED
    await expect(repo.deletePlant(mother.id)).rejects.toMatchObject({
      code: 'LINEAGE_PROTECTED',
    });

    // Assign TAG-010 to clone 1, conflict on clone 2 without forceReassign, succeed with forceReassign
    const c1 = cloneResult.clones[0]!;
    const c2 = cloneResult.clones[1]!;

    const assigned1 = await repo.assignTag('TAG-010', {
      plantInstanceId: c1.id,
      forceReassign: false,
    });
    expect(assigned1.status).toBe('assigned');
    expect(assigned1.plant?.id).toBe(c1.id);

    await expect(
      repo.assignTag('TAG-010', { plantInstanceId: c2.id, forceReassign: false }),
    ).rejects.toBeInstanceOf(RepositoryError);

    const reassigned = await repo.assignTag('TAG-010', {
      plantInstanceId: c2.id,
      forceReassign: true,
    });
    expect(reassigned.plant?.id).toBe(c2.id);
    expect(reassigned.history).toHaveLength(2);
    expect(reassigned.history.filter((h) => h.unassignedAt === null)).toHaveLength(1);

    // Zone batch feed logs only for checked plant IDs
    const presets = await repo.listFeedPresets();
    const batchEvents = await repo.createZoneBatchEvent({
      zoneId: dome.id,
      eventType: 'feed',
      plantInstanceIds: [c1.id],
      feedPresetId: presets[0]!.id,
    });
    expect(batchEvents).toHaveLength(1);
    expect(batchEvents[0]!.feedPresetSnapshot?.name).toBe(presets[0]!.name);

    // Phenotype comparison rollup returns scored rows
    const comparison = await repo.getPhenotypeComparison();
    expect(comparison.length).toBeGreaterThanOrEqual(2);
  });

  it('batch-creates sequential phenotypes for a seed pack and rejects code conflicts atomically', async () => {
    const repo = new DemoRepository('cannabis');
    repo.reset();

    const cultivar = await repo.createCultivar({
      name: 'Lemon Haze F2',
      breeder: 'Test Breeder',
    });

    const created = await repo.batchCreatePhenotypes({
      cultivarId: cultivar.id,
      prefix: 'LH-',
      startNumber: 1,
      count: 10,
      padLength: 2,
      verdict: 'evaluating',
      notes: '10-pack feminized seeds',
    });

    expect(created).toHaveLength(10);
    expect(created[0]!.code).toBe('LH-01');
    expect(created[9]!.code).toBe('LH-10');
    expect(created.every((p) => p.notes === '10-pack feminized seeds')).toBe(true);

    // Overlapping range must fail with 409 CONFLICT without adding partial records
    await expect(
      repo.batchCreatePhenotypes({
        cultivarId: cultivar.id,
        prefix: 'LH-',
        startNumber: 9,
        count: 3,
        padLength: 2,
        verdict: 'evaluating',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    const allForCultivar = await repo.listPhenotypes(cultivar.id);
    expect(allForCultivar).toHaveLength(10);
  });

  it('allows reassigning an existing plant to a different phenotype and strain', async () => {
    const repo = new DemoRepository('cannabis');
    repo.reset();

    const plants = await repo.listPlants();
    const target = plants[0]!;
    const newCultivar = await repo.createCultivar({
      name: 'Northern Lights #5',
      geneticProfile: { floweringDaysMin: 49, floweringDaysMax: 56 },
    });
    const newPheno = await repo.createPhenotype({
      cultivarId: newCultivar.id,
      code: 'NL-01',
      verdict: 'evaluating',
    });

    const updated = await repo.updatePlant(target.id, { phenotypeId: newPheno.id });
    expect(updated.phenotypeId).toBe(newPheno.id);
    expect(updated.phenotypeCode).toBe('NL-01');
    expect(updated.cultivarId).toBe(newCultivar.id);
    expect(updated.cultivarName).toBe('Northern Lights #5');
    expect(updated.effectiveGeneticProfile?.floweringDaysMin).toBe(49);

    await expect(
      repo.updatePlant(target.id, { phenotypeId: 'non-existent-pheno' }),
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});
