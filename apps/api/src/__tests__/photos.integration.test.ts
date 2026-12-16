import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDb, getDb } from '../db/index.js';
import { plantInstances, users } from '../db/schema.js';
import { detectImageMagicBytes, jpegContainsExif } from '../modules/photos/photoMagicBytes.js';
import { hashPassword } from '../utils/password.js';

// Minimal valid 1x1 PNG binary
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

describe('Authenticated Photo Uploads & Magic-Byte Security', () => {
  const app = createApp();
  const testUserId = randomUUID();
  const testEmail = `photo-test-${testUserId.slice(0, 8)}@gg.home.example`;
  const testPassword = 'PhotoTestPassword2026!';
  let plantId = '';

  beforeAll(async () => {
    const db = getDb();
    const now = new Date();
    await db.insert(users).values({
      id: testUserId,
      email: testEmail,
      passwordHash: await hashPassword(testPassword),
      displayName: 'Photo Tester',
      createdAt: now,
      updatedAt: now,
    });

    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: testEmail, password: testPassword });

    const sp = await agent.post('/api/spaces').set('X-GG-Request', '1').send({ name: 'Photo Space' });
    const zn = await agent
      .post('/api/zones')
      .set('X-GG-Request', '1')
      .send({ spaceId: sp.body.id, name: 'Photo Tent' });
    const cu = await agent.post('/api/cultivars').set('X-GG-Request', '1').send({ name: 'Photo Kush' });
    const ph = await agent
      .post('/api/phenotypes')
      .set('X-GG-Request', '1')
      .send({ cultivarId: cu.body.id, code: 'PK-01' });
    const pl = await agent.post('/api/plants').set('X-GG-Request', '1').send({
      phenotypeId: ph.body.id,
      zoneId: zn.body.id,
      displayName: 'PK-01 Plant',
    });
    plantId = pl.body.id as string;
  });

  afterAll(async () => {
    const db = getDb();
    await db
      .update(plantInstances)
      .set({ parentInstanceId: null })
      .where(eq(plantInstances.userId, testUserId));
    await db.delete(plantInstances).where(eq(plantInstances.userId, testUserId));
    await db.delete(users).where(eq(users.id, testUserId));
    await closeDb();
  });

  it('detects magic bytes and EXIF segments accurately', () => {
    expect(detectImageMagicBytes(TINY_PNG)?.mimeType).toBe('image/png');
    expect(detectImageMagicBytes(Buffer.from('<html>not an image</html>'))).toBeNull();

    const jpegWithExif = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0e]),
      Buffer.from('Exif\0\0GPS_DATA', 'ascii'),
      Buffer.from([0xff, 0xd9]),
    ]);
    expect(jpegContainsExif(jpegWithExif)).toBe(true);
  });

  it('rejects unauthenticated uploads/reads, rejects spoofed MIME files, and serves authenticated photos safely', async () => {
    // 1. Unauthenticated upload -> 401
    const unauthUpload = await request(app)
      .post('/api/photos')
      .set('X-GG-Request', '1')
      .field('plantInstanceId', plantId)
      .attach('file', TINY_PNG, { filename: 'tiny.png', contentType: 'image/png' });
    expect(unauthUpload.status).toBe(401);

    // 2. Authenticated agent
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login')
      .set('X-GG-Request', '1')
      .send({ email: testEmail, password: testPassword });

    // 3. Spoofed non-image claiming to be image/jpeg -> 400
    const spoofed = await agent
      .post('/api/photos')
      .set('X-GG-Request', '1')
      .field('plantInstanceId', plantId)
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error).toBe('INVALID_IMAGE_TYPE');

    // 4. Valid PNG upload -> 201
    const uploadRes = await agent
      .post('/api/photos')
      .set('X-GG-Request', '1')
      .field('plantInstanceId', plantId)
      .field('caption', 'Day 34 Frost')
      .attach('file', TINY_PNG, { filename: 'frost.png', contentType: 'image/png' });
    expect(uploadRes.status).toBe(201);
    const photoId = uploadRes.body.id as string;
    expect(uploadRes.body.url).toBe(`/api/photos/${photoId}/file`);

    // 5. Unauthenticated read of photo URL -> 401
    const unauthRead = await request(app).get(`/api/photos/${photoId}/file`);
    expect(unauthRead.status).toBe(401);

    // 6. Authenticated read returns PNG with nosniff header
    const authRead = await agent.get(`/api/photos/${photoId}/file`);
    expect(authRead.status).toBe(200);
    expect(authRead.headers['content-type']).toContain('image/png');
    expect(authRead.headers['x-content-type-options']).toBe('nosniff');

    // 7. Delete cleans up DB and disk
    const delRes = await agent.delete(`/api/photos/${photoId}`).set('X-GG-Request', '1');
    expect(delRes.status).toBe(204);

    const afterDel = await agent.get(`/api/photos/${photoId}/file`);
    expect(afterDel.status).toBe(404);
  });
});
