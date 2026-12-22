import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, getDb } from '../db/index.js';
import { plantInstances, users } from '../db/schema.js';
import { ensureUserHousehold } from '../db/seed.js';
import { hashPassword } from '../utils/password.js';

describe('Full CRUD, 409 Safe-Delete Guards, Account Self-Service & Admin/Household Controls', () => {
  const app = createApp();
  const adminId = randomUUID();
  const suffix = adminId.slice(0, 8);
  const adminEmail = `crud-admin-${suffix}@gg.home.example`;
  const adminPass = 'AdminPass2026!';
  let adminHouseholdId = '';

  beforeAll(async () => {
    const db = getDb();
    const now = new Date();
    await db.insert(users).values({
      id: adminId,
      email: adminEmail,
      passwordHash: await hashPassword(adminPass),
      displayName: 'CRUD Admin',
      role: 'admin',
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    adminHouseholdId = await ensureUserHousehold(adminId, 'CRUD Admin');
  });

  afterAll(async () => {
    const db = getDb();
    const createdUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(like(users.email, `crud-%-${suffix}@gg.home.example`));
    for (const u of createdUsers) {
      await db
        .update(plantInstances)
        .set({ parentInstanceId: null })
        .where(eq(plantInstances.userId, u.id));
      await db.delete(plantInstances).where(eq(plantInstances.userId, u.id));
      await db.delete(users).where(eq(users.id, u.id));
    }
    await closeDb();
  });

  it('enforces 409 safe-delete guards and allows full CRUD once dependencies are cleared', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: adminEmail, password: adminPass });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('admin');

    const space = (
      await agent.post('/api/spaces').set('X-GG-Request', '1').send({ name: 'Test Space' })
    ).body;
    const zone = (
      await agent
        .post('/api/zones')
        .set('X-GG-Request', '1')
        .send({ spaceId: space.id, name: 'Test Tent' })
    ).body;
    const run = (
      await agent.post('/api/grow-runs').set('X-GG-Request', '1').send({ name: 'Test Run' })
    ).body;
    const cultivar = (
      await agent.post('/api/cultivars').set('X-GG-Request', '1').send({ name: 'Test Strain' })
    ).body;
    const pheno = (
      await agent
        .post('/api/phenotypes')
        .set('X-GG-Request', '1')
        .send({ cultivarId: cultivar.id, code: 'TS-01' })
    ).body;
    const tag = (
      await agent
        .post('/api/tags/batch')
        .set('X-GG-Request', '1')
        .send({ prefix: 'TST-', startNumber: 1, count: 1, padLength: 3 })
    ).body[0];

    const plant = (
      await agent.post('/api/plants').set('X-GG-Request', '1').send({
        phenotypeId: pheno.id,
        zoneId: zone.id,
        runId: run.id,
        displayName: 'TS-01 Seed',
        tagCode: tag.tagCode,
      })
    ).body;

    // Reassign plant to another phenotype/strain and verify 404 on unknown phenotype
    const secondCultivar = (
      await agent
        .post('/api/cultivars')
        .set('X-GG-Request', '1')
        .send({ name: 'Reassigned Strain' })
    ).body;
    const secondPheno = (
      await agent
        .post('/api/phenotypes')
        .set('X-GG-Request', '1')
        .send({ cultivarId: secondCultivar.id, code: 'RS-01' })
    ).body;

    const reassignRes = await agent
      .patch(`/api/plants/${plant.id}`)
      .set('X-GG-Request', '1')
      .send({ phenotypeId: secondPheno.id });
    expect(reassignRes.status).toBe(200);
    expect(reassignRes.body.phenotypeId).toBe(secondPheno.id);
    expect(reassignRes.body.phenotypeCode).toBe('RS-01');
    expect(reassignRes.body.cultivarId).toBe(secondCultivar.id);
    expect(reassignRes.body.cultivarName).toBe('Reassigned Strain');

    const badPhenoRes = await agent
      .patch(`/api/plants/${plant.id}`)
      .set('X-GG-Request', '1')
      .send({ phenotypeId: '00000000-0000-0000-0000-000000000000' });
    expect(badPhenoRes.status).toBe(404);

    // Reassign back and clean up temporary cultivar/phenotype
    expect(
      (
        await agent
          .patch(`/api/plants/${plant.id}`)
          .set('X-GG-Request', '1')
          .send({ phenotypeId: pheno.id })
      ).status,
    ).toBe(200);
    expect(
      (await agent.delete(`/api/phenotypes/${secondPheno.id}`).set('X-GG-Request', '1')).status,
    ).toBe(204);
    expect(
      (await agent.delete(`/api/cultivars/${secondCultivar.id}`).set('X-GG-Request', '1')).status,
    ).toBe(204);

    // 409 guards while linked
    expect((await agent.delete(`/api/spaces/${space.id}`).set('X-GG-Request', '1')).status).toBe(409);
    expect((await agent.delete(`/api/zones/${zone.id}`).set('X-GG-Request', '1')).status).toBe(409);
    expect((await agent.delete(`/api/cultivars/${cultivar.id}`).set('X-GG-Request', '1')).status).toBe(409);
    expect((await agent.delete(`/api/phenotypes/${pheno.id}`).set('X-GG-Request', '1')).status).toBe(409);
    expect((await agent.delete(`/api/tags/${tag.id}`).set('X-GG-Request', '1')).status).toBe(409);

    // Edit tag label + edit event + clear evaluation
    const patchedTag = await agent
      .patch(`/api/tags/${tag.id}`)
      .set('X-GG-Request', '1')
      .send({ label: 'Green Stake' });
    expect(patchedTag.status).toBe(200);
    expect(patchedTag.body.label).toBe('Green Stake');

    const ev = (
      await agent
        .post('/api/events')
        .set('X-GG-Request', '1')
        .send({ plantInstanceId: plant.id, eventType: 'note', notes: 'Initial' })
    ).body;
    const patchedEv = await agent
      .patch(`/api/events/${ev.id}`)
      .set('X-GG-Request', '1')
      .send({ notes: 'Edited note' });
    expect(patchedEv.status).toBe(200);
    expect(patchedEv.body.notes).toBe('Edited note');

    await agent
      .put(`/api/plants/${plant.id}/evaluation`)
      .set('X-GG-Request', '1')
      .send({ vigor: 5 });
    expect(
      (await agent.delete(`/api/plants/${plant.id}/evaluation`).set('X-GG-Request', '1')).status,
    ).toBe(204);

    // Grow run deletes cleanly (ON DELETE SET NULL on plant)
    expect((await agent.delete(`/api/grow-runs/${run.id}`).set('X-GG-Request', '1')).status).toBe(204);

    // Release tag, delete plant, then delete tag, zone, space, pheno, cultivar cleanly
    await agent.post(`/api/tags/${tag.tagCode}/release`).set('X-GG-Request', '1');
    expect((await agent.delete(`/api/plants/${plant.id}`).set('X-GG-Request', '1')).status).toBe(204);
    expect((await agent.delete(`/api/tags/${tag.id}`).set('X-GG-Request', '1')).status).toBe(204);
    expect((await agent.delete(`/api/zones/${zone.id}`).set('X-GG-Request', '1')).status).toBe(204);
    expect((await agent.delete(`/api/spaces/${space.id}`).set('X-GG-Request', '1')).status).toBe(204);
    expect((await agent.delete(`/api/phenotypes/${pheno.id}`).set('X-GG-Request', '1')).status).toBe(204);
    expect((await agent.delete(`/api/cultivars/${cultivar.id}`).set('X-GG-Request', '1')).status).toBe(204);
  });

  it('supports shared household collaboration, admin user lifecycle, self-lockout protection, and account self-service', async () => {
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: adminEmail, password: adminPass });

    // Admin creates a shared space
    const sharedSpace = (
      await adminAgent
        .post('/api/spaces')
        .set('X-GG-Request', '1')
        .send({ name: 'Shared Household Tent Room' })
    ).body;

    // Admin cannot delete self
    const selfDel = await adminAgent
      .delete(`/api/admin/users/${adminId}`)
      .set('X-GG-Request', '1');
    expect(selfDel.status).toBe(400);
    expect(selfDel.body.error).toBe('SELF_LOCKOUT');

    // Admin creates a regular user in the SAME shared household
    const memberEmail = `crud-member-${suffix}@gg.home.example`;
    const memberCreate = await adminAgent
      .post('/api/admin/users')
      .set('X-GG-Request', '1')
      .send({
        email: memberEmail,
        displayName: 'Household Partner',
        password: 'PartnerPass2026!',
        role: 'user',
        householdId: adminHouseholdId,
      });
    expect(memberCreate.status).toBe(201);
    const memberId = memberCreate.body.id as string;

    // Member logs in, sees the admin's shared space, and is blocked (403) from /api/admin/users
    const memberAgent = request.agent(app);
    const memberLogin = await memberAgent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: memberEmail, password: 'PartnerPass2026!' });
    expect(memberLogin.status).toBe(200);
    expect(memberLogin.body.user.householdId).toBe(adminHouseholdId);

    const memberSpaces = await memberAgent.get('/api/spaces');
    expect(memberSpaces.status).toBe(200);
    expect(memberSpaces.body.some((s: { id: string }) => s.id === sharedSpace.id)).toBe(true);

    const memberAdminAttempt = await memberAgent.get('/api/admin/users');
    expect(memberAdminAttempt.status).toBe(403);

    // Member updates own profile & changes password
    const profileRes = await memberAgent
      .patch('/api/account/profile')
      .set('X-GG-Request', '1')
      .send({ displayName: 'Partner Updated' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.user.displayName).toBe('Partner Updated');

    const pwRes = await memberAgent
      .post('/api/account/change-password')
      .set('X-GG-Request', '1')
      .send({ currentPassword: 'PartnerPass2026!', newPassword: 'NewPartnerPass2026!' });
    expect(pwRes.status).toBe(204);

    // Admin disables member -> member immediately gets 403 ACCOUNT_DISABLED
    const disableRes = await adminAgent
      .patch(`/api/admin/users/${memberId}`)
      .set('X-GG-Request', '1')
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.isActive).toBe(false);

    const disabledCall = await memberAgent.get('/api/spaces');
    expect(disabledCall.status).toBe(403);
    expect(disabledCall.body.error).toBe('ACCOUNT_DISABLED');

    // Admin creates a dedicated household owned by member, renames it, verifies 409 guard, then deletes when empty
    const createHhRes = await adminAgent
      .post('/api/admin/households')
      .set('X-GG-Request', '1')
      .send({ name: 'Partner Tent Collective', ownerUserId: memberId });
    expect(createHhRes.status).toBe(201);
    const createdHhId = createHhRes.body.id as string;
    expect(createHhRes.body.memberCount).toBe(1);

    const renameHhRes = await adminAgent
      .patch(`/api/admin/households/${createdHhId}`)
      .set('X-GG-Request', '1')
      .send({ name: 'Partner Basement Grow' });
    expect(renameHhRes.status).toBe(200);
    expect(renameHhRes.body.name).toBe('Partner Basement Grow');

    const deleteBusyHh = await adminAgent
      .delete(`/api/admin/households/${createdHhId}`)
      .set('X-GG-Request', '1');
    expect(deleteBusyHh.status).toBe(409);
    expect(deleteBusyHh.body.error).toBe('HOUSEHOLD_HAS_MEMBERS');

    // Move member back to admin's household so the custom household becomes empty and deletable
    const moveBackRes = await adminAgent
      .patch(`/api/admin/users/${memberId}`)
      .set('X-GG-Request', '1')
      .send({ householdId: adminHouseholdId });
    expect(moveBackRes.status).toBe(200);

    const deleteEmptyHh = await adminAgent
      .delete(`/api/admin/households/${createdHhId}`)
      .set('X-GG-Request', '1');
    expect(deleteEmptyHh.status).toBe(204);

    // Admin deletes member & shared space cleanly
    expect(
      (await adminAgent.delete(`/api/admin/users/${memberId}`).set('X-GG-Request', '1')).status,
    ).toBe(204);
    expect(
      (await adminAgent.delete(`/api/spaces/${sharedSpace.id}`).set('X-GG-Request', '1')).status,
    ).toBe(204);
  });
});
