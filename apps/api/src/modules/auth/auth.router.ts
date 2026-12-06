import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { loginInputSchema, type AuthUser, type LoginInput } from '@gg/shared';
import { getDb } from '../../db/index.js';
import { refreshTokens, users } from '../../db/schema.js';
import { getAuthUserId, requireAuth, requireCsrfHeader } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler } from '../../utils/errors.js';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  clearAuthCookies,
  generateRefreshToken,
  hashRefreshToken,
  setAuthCookies,
  signAccessToken,
} from '../../utils/jwt.js';
import { verifyPassword } from '../../utils/password.js';
import { getEnv } from '../../config/env.js';

export const authRouter = Router();

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => getEnv().NODE_ENV === 'test',
  message: { error: 'TOO_MANY_REQUESTS', message: 'Too many login attempts; try again later' },
});

authRouter.post(
  '/login',
  loginRateLimiter,
  requireCsrfHeader,
  validateBody(loginInputSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as LoginInput;
    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const accessToken = signAccessToken(user.id, user.email);
    const rawRefreshToken = generateRefreshToken();
    const now = new Date();

    await db.insert(refreshTokens).values({
      id: randomUUID(),
      userId: user.id,
      tokenHash: hashRefreshToken(rawRefreshToken),
      userAgent: req.header('user-agent')?.slice(0, 255) ?? null,
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      revokedAt: null,
      createdAt: now,
    });

    setAuthCookies(res, accessToken, rawRefreshToken);

    const responseUser: AuthUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
    };
    res.json({ user: responseUser });
  }),
);

authRouter.post(
  '/refresh',
  requireCsrfHeader,
  asyncHandler(async (req, res) => {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawRefreshToken) {
      clearAuthCookies(res);
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token missing');
    }

    const db = getDb();
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const now = new Date();

    const rows = await db
      .select({
        token: refreshTokens,
        user: users,
      })
      .from(refreshTokens)
      .innerJoin(users, eq(refreshTokens.userId, users.id))
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .limit(1);

    const record = rows[0];
    if (!record) {
      clearAuthCookies(res);
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
    }

    const newRawRefreshToken = generateRefreshToken();
    const newAccessToken = signAccessToken(record.user.id, record.user.email);

    await db.transaction(async (tx) => {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(eq(refreshTokens.id, record.token.id));

      await tx.insert(refreshTokens).values({
        id: randomUUID(),
        userId: record.user.id,
        tokenHash: hashRefreshToken(newRawRefreshToken),
        userAgent: req.header('user-agent')?.slice(0, 255) ?? null,
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        revokedAt: null,
        createdAt: now,
      });
    });

    setAuthCookies(res, newAccessToken, newRawRefreshToken);

    const responseUser: AuthUser = {
      id: record.user.id,
      email: record.user.email,
      displayName: record.user.displayName,
    };
    res.json({ user: responseUser });
  }),
);

authRouter.post(
  '/logout',
  requireCsrfHeader,
  asyncHandler(async (req, res) => {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawRefreshToken) {
      const db = getDb();
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.tokenHash, hashRefreshToken(rawRefreshToken)));
    }
    clearAuthCookies(res);
    res.status(204).end();
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = getAuthUserId(req);
    const db = getDb();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const user = rows[0];
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not found');
    }
    const responseUser: AuthUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
    };
    res.json({ user: responseUser });
  }),
);
