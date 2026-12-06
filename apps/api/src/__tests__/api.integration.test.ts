import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { getEnv } from '../config/env.js';
import { closeDb, getDb } from '../db/index.js';
import { plantInstances, users } from '../db/schema.js';
import { ACCESS_COOKIE_NAME } from '../utils/jwt.js';
import { hashPassword } from '../utils/password.js';

describe('Garden Guardian v2 API — Auth & Core Transactional Flows', () => {
  const app = createApp();
  const testUserId = randomUUID();
  const testEmail = `test-${testUserId.slice(0, 8)}@gg.home.example`;
  const testPassword = 'TestPassword2026!';

  beforeAll(async () => {
    const db = getDb();
    const now = new Date();
    await db.insert(users).values({
      id: testUserId,
      email: testEmail,
      passwordHash: await hashPassword(testPassword),
      displayName: 'Test Grower',
      createdAt: now,
      updatedAt: now,
    });
  });

  afterAll(async () => {
    const db = getDb();
    // Respect ON DELETE RESTRICT on plant_instances lineage/phenotype/zone FKs during test teardown
    const testUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(like(users.email, 'test-%@gg.home.example'));
    for (const u of testUsers) {
      await db
        .update(plantInstances)
        .set({ parentInstanceId: null })
        .where(eq(plantInstances.userId, u.id));
      await db.delete(plantInstances).where(eq(plantInstances.userId, u.id));
      await db.delete(users).where(eq(users.id, u.id));
    }
    await closeDb();
  });

  it('rejects unauthenticated and tampered-JWT requests with 401 and has no public register route', async () => {
    const unauth = await request(app).get('/api/spaces');
    expect(unauth.status).toBe(401);

    // Unsigned / wrong-secret JWT must be rejected (never base64-only decode)
    const forgedToken = jwt.sign(
      { sub: testUserId, email: testEmail, type: 'access' },
      'wrong-secret-key-that-must-fail-verification',
      { algorithm: 'HS256', expiresIn: 600 },
    );
    const forged = await request(app)
      .get('/api/spaces')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${forgedToken}`);
    expect(forged.status).toBe(401);

    // No public registration route exists (unauthenticated requests rejected with 401/404)
    const registerRes = await request(app)
      .post('/api/auth/register')
      .set('X-GG-Request', '1')
      .send({ email: 'hacker@example.com', password: 'password123' });
    expect([401, 404]).toContain(registerRes.status);
  });

  it('authenticates via verified HttpOnly cookies, enforces CSRF header, rotates refresh token, and revokes on logout', async () => {
    const agent = request.agent(app);

    const badPass = await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: testEmail, password: 'WrongPassword!' });
    expect(badPass.status).toBe(401);

    const loginRes = await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: testEmail, password: testPassword });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe(testEmail);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(testUserId);

    // Missing CSRF header on cookie-authenticated write returns 403
    const missingCsrf = await agent.post('/api/spaces').send({ name: 'Should Fail' });
    expect(missingCsrf.status).toBe(403);

    // Refresh rotates token cleanly
    const refreshRes = await agent.post('/api/auth/refresh').set('X-GG-Request', '1');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.user.id).toBe(testUserId);

    // Logout revokes refresh token and clears cookies
    const logoutRes = await agent.post('/api/auth/logout').set('X-GG-Request', '1');
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('executes full end-to-end pheno-hunt flows: spaces/zones, clones, QR reassignment, batch feed, preset archive, and evaluation rollup', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: testEmail, password: testPassword });
    expect(login.status).toBe(200);

    // 1. Space & Zones
    const spaceRes = await agent
      .post('/api/spaces')
      .set('X-GG-Request', '1')
      .send({ name: 'Basement Grow' });
    expect(spaceRes.status).toBe(201);
    const spaceId = spaceRes.body.id as string;

    const domeRes = await agent
      .post('/api/zones')
      .set('X-GG-Request', '1')
      .send({ spaceId, name: 'Clone Dome' });
    const flowerZoneRes = await agent
      .post('/api/zones')
      .set('X-GG-Request', '1')
      .send({ spaceId, name: 'Flower Tent' });
    expect(domeRes.status).toBe(201);
    expect(flowerZoneRes.status).toBe(201);
    const domeZoneId = domeRes.body.id as string;
    const flowerZoneId = flowerZoneRes.body.id as string;

    // 2. Cultivar, Phenotype & Mother Plant
    const cultivarRes = await agent
      .post('/api/cultivars')
      .set('X-GG-Request', '1')
      .send({ name: 'Blue Dream F2', breeder: 'Home Breeder' });
    expect(cultivarRes.status).toBe(201);
    const cultivarId = cultivarRes.body.id as string;

    const phenoRes = await agent
      .post('/api/phenotypes')
      .set('X-GG-Request', '1')
      .send({ cultivarId, code: 'BD-04' });
    expect(phenoRes.status).toBe(201);
    const phenotypeId = phenoRes.body.id as string;

    const motherRes = await agent
      .post('/api/plants')
      .set('X-GG-Request', '1')
      .send({
        phenotypeId,
        zoneId: domeZoneId,
        displayName: 'Blue Dream #4 Mother',
        originType: 'seed',
        sex: 'female',
        role: 'mother',
        stage: 'veg',
      });
    expect(motherRes.status).toBe(201);
    const motherId = motherRes.body.id as string;

    // 3. Rapid Take Clones (N=2) -> Gen 1 children + clone_taken event on parent
    const clonesRes = await agent
      .post(`/api/plants/${motherId}/clones`)
      .set('X-GG-Request', '1')
      .send({ count: 2, zoneId: domeZoneId, role: 'hunt' });
    expect(clonesRes.status).toBe(201);
    expect(clonesRes.body.clones).toHaveLength(2);
    expect(clonesRes.body.clones[0].generation).toBe(1);
    expect(clonesRes.body.clones[0].parentInstanceId).toBe(motherId);
    expect(clonesRes.body.clones[0].phenotypeId).toBe(phenotypeId);
    expect(clonesRes.body.parentEvent.eventType).toBe('clone_taken');

    const clone1Id = clonesRes.body.clones[0].id as string;
    const clone2Id = clonesRes.body.clones[1].id as string;

    // Parent delete protection while descendants exist
    const deleteMotherRes = await agent
      .delete(`/api/plants/${motherId}`)
      .set('X-GG-Request', '1');
    expect(deleteMotherRes.status).toBe(409);
    expect(deleteMotherRes.body.error).toBe('LINEAGE_PROTECTED');

    // Lineage tree returns seed root with 2 children
    const lineageRes = await agent.get(`/api/plants/${clone1Id}/lineage`);
    expect(lineageRes.status).toBe(200);
    expect(lineageRes.body).toHaveLength(1);
    expect(lineageRes.body[0].plant.id).toBe(motherId);
    expect(lineageRes.body[0].children).toHaveLength(2);

    // 4. Batch QR tags + Assignment + Reassignment conflict & history preservation
    const batchTagsRes = await agent
      .post('/api/tags/batch')
      .set('X-GG-Request', '1')
      .send({ prefix: 'TAG-', startNumber: 1, count: 3, padLength: 3 });
    expect(batchTagsRes.status).toBe(201);
    expect(batchTagsRes.body.map((t: { tagCode: string }) => t.tagCode)).toEqual([
      'TAG-001',
      'TAG-002',
      'TAG-003',
    ]);

    const assign1 = await agent
      .post('/api/tags/TAG-001/assign')
      .set('X-GG-Request', '1')
      .send({ plantInstanceId: clone1Id });
    expect(assign1.status).toBe(200);
    expect(assign1.body.status).toBe('assigned');
    expect(assign1.body.plant.id).toBe(clone1Id);

    // Attempting to assign TAG-001 to clone2 without forceReassign must return 409
    const conflictAssign = await agent
      .post('/api/tags/TAG-001/assign')
      .set('X-GG-Request', '1')
      .send({ plantInstanceId: clone2Id });
    expect(conflictAssign.status).toBe(409);
    expect(conflictAssign.body.error).toBe('TAG_ALREADY_ASSIGNED');

    // Reassigning with forceReassign archives prior assignment and binds clone2
    const forceAssign = await agent
      .post('/api/tags/TAG-001/assign')
      .set('X-GG-Request', '1')
      .send({ plantInstanceId: clone2Id, forceReassign: true });
    expect(forceAssign.status).toBe(200);
    expect(forceAssign.body.plant.id).toBe(clone2Id);
    expect(forceAssign.body.history).toHaveLength(2);
    expect(forceAssign.body.history.filter((h: { unassignedAt: string | null }) => h.unassignedAt === null)).toHaveLength(1);

    // 5. Feed Preset + Zone Batch Feed (excluding clone2) + Soft-Archive snapshot preservation
    const presetRes = await agent
      .post('/api/feed-presets')
      .set('X-GG-Request', '1')
      .send({
        name: 'Bloom Week 5',
        description: '4ml/gal Bloom + 2ml/gal CalMag',
        targetPh: 6.2,
        targetEc: 1.8,
        targetPpm: 900,
      });
    expect(presetRes.status).toBe(201);
    const presetId = presetRes.body.id as string;

    // Move clone1 & clone2 to Flower Tent, then batch feed ONLY clone1
    await agent
      .post('/api/events')
      .set('X-GG-Request', '1')
      .send({ plantInstanceId: clone1Id, eventType: 'move_zone', toZoneId: flowerZoneId });
    await agent
      .post('/api/events')
      .set('X-GG-Request', '1')
      .send({ plantInstanceId: clone2Id, eventType: 'move_zone', toZoneId: flowerZoneId });

    const batchFeedRes = await agent
      .post('/api/events/zone-batch')
      .set('X-GG-Request', '1')
      .send({
        zoneId: flowerZoneId,
        eventType: 'feed',
        plantInstanceIds: [clone1Id],
        feedPresetId: presetId,
      });
    expect(batchFeedRes.status).toBe(201);
    expect(batchFeedRes.body).toHaveLength(1);
    expect(batchFeedRes.body[0].feedPresetSnapshot.name).toBe('Bloom Week 5');

    // Soft-archive the preset; historical event keeps its snapshot
    const archivePresetRes = await agent
      .delete(`/api/feed-presets/${presetId}`)
      .set('X-GG-Request', '1');
    expect(archivePresetRes.status).toBe(200);
    expect(archivePresetRes.body.isArchived).toBe(true);

    const clone1Events = await agent.get(`/api/plants/${clone1Id}/events`);
    expect(clone1Events.status).toBe(200);
    const feedEvent = clone1Events.body.find((e: { eventType: string }) => e.eventType === 'feed');
    expect(feedEvent.feedPresetSnapshot.name).toBe('Bloom Week 5');

    // 6. Stage change milestone auto-stamping + Pheno Evaluation + Comparison Rollup
    await agent
      .post('/api/events')
      .set('X-GG-Request', '1')
      .send({
        plantInstanceId: clone1Id,
        eventType: 'stage_change',
        toStage: 'veg',
        occurredAt: '2026-01-10T00:00:00.000Z',
      });
    await agent
      .post('/api/events')
      .set('X-GG-Request', '1')
      .send({
        plantInstanceId: clone1Id,
        eventType: 'stage_change',
        toStage: 'flower',
        occurredAt: '2026-02-01T00:00:00.000Z',
      });
    await agent
      .post('/api/events')
      .set('X-GG-Request', '1')
      .send({
        plantInstanceId: clone1Id,
        eventType: 'stage_change',
        toStage: 'dry',
        occurredAt: '2026-04-05T00:00:00.000Z',
      });

    const updatedClone1 = await agent.get(`/api/plants/${clone1Id}`);
    expect(updatedClone1.body.status).toBe('harvested');
    expect(updatedClone1.body.rootedAt).toBe('2026-01-10T00:00:00.000Z');
    expect(updatedClone1.body.flippedAt).toBe('2026-02-01T00:00:00.000Z');
    expect(updatedClone1.body.harvestedAt).toBe('2026-04-05T00:00:00.000Z');

    const evalRes = await agent
      .put(`/api/plants/${clone1Id}/evaluation`)
      .set('X-GG-Request', '1')
      .send({
        rootingSpeed: 5,
        vigor: 4,
        dryYieldGrams: 118.5,
        aromaScore: 5,
        aromaTags: ['Berry', 'Gas/Fuel'],
      });
    expect(evalRes.status).toBe(201);
    expect(evalRes.body.dryYieldGrams).toBe(118.5);

    const comparisonRes = await agent.get(`/api/phenotypes/comparison?cultivarId=${cultivarId}`);
    expect(comparisonRes.status).toBe(200);
    expect(comparisonRes.body).toHaveLength(1);
    expect(comparisonRes.body[0].instanceCount).toBe(3);
    expect(comparisonRes.body[0].totalDryYieldGrams).toBe(118.5);
    expect(comparisonRes.body[0].avgFloweringDays).toBe(63);
    expect(comparisonRes.body[0].aromaTags).toEqual(['Berry', 'Gas/Fuel']);

    // Verify getEnv() is sane
    expect(getEnv().JWT_ACCESS_SECRET.length).toBeGreaterThanOrEqual(32);
  });
});
