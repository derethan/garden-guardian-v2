import { Router } from 'express';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
  type UserSession,
} from '@gg/shared';
import { getDb } from '../../db/index.js';
import { refreshTokens, users } from '../../db/schema.js';
import { getActorUserId } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIso } from '../../utils/errors.js';
import { REFRESH_COOKIE_NAME, hashRefreshToken } from '../../utils/jwt.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { fetchAuthUserById } from '../auth/auth.router.js';

export const accountRouter = Router();

accountRouter.patch(
  '/profile',
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const input = req.body as UpdateProfileInput;
    const db = getDb();

    const rows = await db.select().from(users).where(eq(users.id, actorId)).limit(1);
    const user = rows[0];
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const nextEmail = input.email ? input.email.trim().toLowerCase() : undefined;
    if (nextEmail && nextEmail !== user.email) {
      if (!input.currentPassword) {
        throw new AppError(
          400,
          'PASSWORD_REQUIRED',
          'Current password is required to change your email address',
        );
      }
      const ok = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!ok) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
      }
    }

    await db
      .update(users)
      .set({
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(nextEmail !== undefined ? { email: nextEmail } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, actorId));

    const updated = await fetchAuthUserById(actorId);
    res.json({ user: updated });
  }),
);

accountRouter.post(
  '/change-password',
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const { currentPassword, newPassword } = req.body as ChangePasswordInput;
    const db = getDb();

    const rows = await db.select().from(users).where(eq(users.id, actorId)).limit(1);
    const user = rows[0];
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }

    const newHash = await hashPassword(newPassword);
    const now = new Date();
    const currentRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const currentHash = currentRefresh ? hashRefreshToken(currentRefresh) : null;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash: newHash, updatedAt: now })
        .where(eq(users.id, actorId));

      // Revoke all other device sessions for security
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          currentHash
            ? and(
                eq(refreshTokens.userId, actorId),
                isNull(refreshTokens.revokedAt),
                ne(refreshTokens.tokenHash, currentHash),
              )
            : and(eq(refreshTokens.userId, actorId), isNull(refreshTokens.revokedAt)),
        );
    });

    res.status(204).end();
  }),
);

accountRouter.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const db = getDb();
    const now = new Date();
    const currentRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const currentHash = currentRefresh ? hashRefreshToken(currentRefresh) : null;

    const rows = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, actorId),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .orderBy(desc(refreshTokens.createdAt));

    const sessions: UserSession[] = rows.map((r) => ({
      id: r.id,
      userAgent: r.userAgent,
      createdAt: toIso(r.createdAt),
      expiresAt: toIso(r.expiresAt),
      isCurrent: currentHash !== null && r.tokenHash === currentHash,
    }));

    res.json(sessions);
  }),
);

accountRouter.delete(
  '/sessions/:id',
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const sessionId = String(req.params.id);
    const db = getDb();

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.id, sessionId), eq(refreshTokens.userId, actorId)));

    res.status(204).end();
  }),
);

accountRouter.post(
  '/sessions/revoke-all',
  asyncHandler(async (req, res) => {
    const actorId = getActorUserId(req);
    const db = getDb();
    const currentRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const currentHash = currentRefresh ? hashRefreshToken(currentRefresh) : null;

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        currentHash
          ? and(
              eq(refreshTokens.userId, actorId),
              isNull(refreshTokens.revokedAt),
              ne(refreshTokens.tokenHash, currentHash),
            )
          : and(eq(refreshTokens.userId, actorId), isNull(refreshTokens.revokedAt)),
      );

    res.status(204).end();
  }),
);
