import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { and, eq } from 'drizzle-orm';
import { updatePlantPhotoSchema, uploadPlantPhotoInputSchema, type UpdatePlantPhotoInput } from '@gg/shared';
import { getEnv } from '../../config/env.js';
import { getDb } from '../../db/index.js';
import { plantEvents, plantInstances, plantPhotos } from '../../db/schema.js';
import { getAuthUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toDate } from '../../utils/errors.js';
import { serializePhoto } from '../genetics/genetics.router.js';
import { detectImageMagicBytes } from './photoMagicBytes.js';

export const photosRouter = Router();

const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_BYTES,
    files: 1,
  },
});

function resolveUploadRoot(): string {
  return path.resolve(process.cwd(), getEnv().UPLOAD_DIR);
}

function safeResolvePhotoPath(storageKey: string): string {
  const root = resolveUploadRoot();
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(root + path.sep) && fullPath !== root) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid photo storage path');
  }
  return fullPath;
}

photosRouter.post(
  '/',
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new AppError(413, 'FILE_TOO_LARGE', 'Photo exceeds 8MB maximum size'));
          return;
        }
        next(new AppError(400, 'UPLOAD_ERROR', err.message));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  },
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new AppError(400, 'FILE_REQUIRED', 'An image file is required');
    }

    const detected = detectImageMagicBytes(file.buffer);
    if (!detected) {
      throw new AppError(
        400,
        'INVALID_IMAGE_TYPE',
        'Uploaded file must be a valid JPEG, PNG, or WebP image',
      );
    }

    const parsedMeta = uploadPlantPhotoInputSchema.safeParse({
      plantInstanceId: req.body.plantInstanceId,
      plantEventId: req.body.plantEventId || null,
      caption: req.body.caption || null,
      width: req.body.width ? Number(req.body.width) : undefined,
      height: req.body.height ? Number(req.body.height) : undefined,
      capturedAt: req.body.capturedAt || undefined,
    });
    if (!parsedMeta.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid photo metadata',
        parsedMeta.error.flatten(),
      );
    }

    const meta = parsedMeta.data;
    const db = getDb();

    const plantRows = await db
      .select({ id: plantInstances.id })
      .from(plantInstances)
      .where(and(eq(plantInstances.id, meta.plantInstanceId), eq(plantInstances.userId, userId)))
      .limit(1);
    if (!plantRows[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Plant not found');
    }

    const photoId = randomUUID();
    const storageKey = `${userId}/${photoId}.${detected.extension}`;
    const fullPath = safeResolvePhotoPath(storageKey);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, file.buffer);

    const now = new Date();
    const capturedAt = meta.capturedAt ? toDate(meta.capturedAt) : now;

    try {
      let linkedEventId = meta.plantEventId ?? null;

      await db.transaction(async (tx) => {
        if (!linkedEventId) {
          linkedEventId = randomUUID();
          await tx.insert(plantEvents).values({
            id: linkedEventId,
            plantInstanceId: meta.plantInstanceId,
            userId,
            eventType: 'photo',
            occurredAt: capturedAt,
            feedPresetId: null,
            feedPresetSnapshot: null,
            fromZoneId: null,
            toZoneId: null,
            fromStage: null,
            toStage: null,
            notes: meta.caption ?? 'Captured photo',
            createdAt: now,
          });
        }

        await tx.insert(plantPhotos).values({
          id: photoId,
          plantInstanceId: meta.plantInstanceId,
          plantEventId: linkedEventId,
          userId,
          storageKey,
          mimeType: detected.mimeType,
          width: meta.width ?? null,
          height: meta.height ?? null,
          sizeBytes: file.buffer.length,
          caption: meta.caption ?? null,
          capturedAt,
          createdAt: now,
        });
      });
    } catch (err) {
      await unlink(fullPath).catch(() => {});
      throw err;
    }

    const created = await db
      .select()
      .from(plantPhotos)
      .where(eq(plantPhotos.id, photoId))
      .limit(1);
    res.status(201).json(serializePhoto(created[0]!));
  }),
);

photosRouter.get(
  '/:id/file',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select()
      .from(plantPhotos)
      .where(and(eq(plantPhotos.id, id), eq(plantPhotos.userId, userId)))
      .limit(1);

    const photo = rows[0];
    if (!photo) {
      throw new AppError(404, 'NOT_FOUND', 'Photo not found');
    }

    const fullPath = safeResolvePhotoPath(photo.storageKey);
    try {
      await stat(fullPath);
    } catch {
      throw new AppError(404, 'FILE_MISSING', 'Photo binary not found on disk');
    }

    res.setHeader('Content-Type', photo.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    createReadStream(fullPath).pipe(res);
  }),
);

photosRouter.patch(
  '/:id',
  validateBody(updatePlantPhotoSchema),
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const input = req.body as UpdatePlantPhotoInput;
    const db = getDb();

    const existing = await db
      .select()
      .from(plantPhotos)
      .where(and(eq(plantPhotos.id, id), eq(plantPhotos.userId, userId)))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'NOT_FOUND', 'Photo not found');
    }

    await db
      .update(plantPhotos)
      .set({ caption: input.caption })
      .where(and(eq(plantPhotos.id, id), eq(plantPhotos.userId, userId)));

    const refreshed = await db.select().from(plantPhotos).where(eq(plantPhotos.id, id)).limit(1);
    res.json(serializePhoto(refreshed[0]!));
  }),
);

photosRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const id = String(req.params.id);
    const db = getDb();

    const rows = await db
      .select()
      .from(plantPhotos)
      .where(and(eq(plantPhotos.id, id), eq(plantPhotos.userId, userId)))
      .limit(1);

    const photo = rows[0];
    if (!photo) {
      throw new AppError(404, 'NOT_FOUND', 'Photo not found');
    }

    await db
      .delete(plantPhotos)
      .where(and(eq(plantPhotos.id, id), eq(plantPhotos.userId, userId)));

    const fullPath = safeResolvePhotoPath(photo.storageKey);
    await unlink(fullPath).catch(() => {});

    res.status(204).end();
  }),
);
