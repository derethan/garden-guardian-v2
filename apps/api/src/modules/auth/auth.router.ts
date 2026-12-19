import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { loginInputSchema, type AuthUser, type LoginInput, type UserRole } from '@gg/shared';
import { getDb } from '../../db/index.js';
import { householdMembers, households, refreshTokens, users } from '../../db/schema.js';
import { getActorUserId, requireAuth, requireCsrfHeader } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, toIsoNullable } from '../../utils/errors.js';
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

export async function fetchAuthUserById(userId: string): Promise<AuthUser | null> {
  const db = getDb();
  const rows = await db
    .select({
      user: users,
      householdId: households.id,
      householdName: households.name,
    })
    .from(users)
    .leftJoin(householdMembers, eq(householdMembers.userId, users.id))
    .leftJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(users.id, userId))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.user.id,
    email: row.user.email,
    displayName: row.user.displayName,
    role: (row.user.role === 'admin' ? 'admin' : 'user') as UserRole,
    isActive: row.user.isActive,
    householdId: row.householdId ?? null,
    householdName: row.householdName ?? null,
    lastLoginAt: toIsoNullable(row.user.lastLoginAt),
  };
}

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

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled by an admin');
    }

    const role: UserRole = user.role === 'admin' ? 'admin' : 'user';
    const accessToken = signAccessToken(user.id, user.email, role);
    const rawRefreshToken = generateRefreshToken();
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.update(users).set({ lastLoginAt: now }).where(eq(users.id, user.id));
      await tx.insert(refreshTokens).values({
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashRefreshToken(rawRefreshToken),
        userAgent: req.header('user-agent')?.slice(0, 255) ?? null,
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        revokedAt: null,
        createdAt: now,
      });
    });

    setAuthCookies(res, accessToken, rawRefreshToken);

    const responseUser = await fetchAuthUserById(user.id);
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

    if (!record.user.isActive) {
      clearAuthCookies(res);
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
    }

    const role: UserRole = record.user.role === 'admin' ? 'admin' : 'user';
    const newRawRefreshToken = generateRefreshToken();
    const newAccessToken = signAccessToken(record.user.id, record.user.email, role);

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

    const responseUser = await fetchAuthUserById(record.user.id);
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
    const userId = getActorUserId(req);
    const responseUser = await fetchAuthUserById(userId);
    if (!responseUser) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not found');
    }
    res.json({ user: responseUser });
  }),
);
