import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@gg/shared';
import { getEnv, shouldUseSecureCookies } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'gg_access_token';
export const REFRESH_COOKIE_NAME = 'gg_refresh_token';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_DAYS = 60;
export const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

export function signAccessToken(userId: string, email: string, role: UserRole = 'user'): string {
  const env = getEnv();
  return jwt.sign(
    { sub: userId, email, role, type: 'access' } satisfies AccessTokenPayload,
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const env = getEnv();
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
    });
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      typeof decoded.sub === 'string' &&
      typeof (decoded as { email?: unknown }).email === 'string' &&
      (decoded as { type?: unknown }).type === 'access'
    ) {
      const rawRole = (decoded as { role?: unknown }).role;
      return {
        sub: decoded.sub,
        email: (decoded as { email: string }).email,
        role: rawRole === 'admin' ? 'admin' : 'user',
        type: 'access',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isSecure = shouldUseSecureCookies();

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

export function clearAuthCookies(res: Response): void {
  const isSecure = shouldUseSecureCookies();

  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
  });

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/api/auth',
  });
}
