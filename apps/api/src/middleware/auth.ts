import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import type { UserRole } from '@gg/shared';
import { getDb } from '../db/index.js';
import { householdMembers, households, users } from '../db/schema.js';
import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../utils/jwt.js';

export interface AuthenticatedRequest extends Request {
  userId: string;
  userEmail: string;
  userRole: UserRole;
  dataOwnerId: string;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requireCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  if (MUTATING_METHODS.has(req.method.toUpperCase())) {
    const header = req.header('x-gg-request');
    if (header !== '1') {
      res.status(403).json({
        error: 'CSRF_HEADER_REQUIRED',
        message: 'Missing required X-GG-Request header',
      });
      return;
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  const authHeader = req.header('authorization');
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  const rawToken = cookieToken || bearerToken;
  if (!rawToken) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required' });
    return;
  }

  const payload = verifyAccessToken(rawToken);
  if (!payload) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid or expired session' });
    return;
  }

  // Enforce CSRF custom header on cookie-authenticated mutating requests
  if (cookieToken && MUTATING_METHODS.has(req.method.toUpperCase())) {
    if (req.header('x-gg-request') !== '1') {
      res.status(403).json({
        error: 'CSRF_HEADER_REQUIRED',
        message: 'Missing required X-GG-Request header',
      });
      return;
    }
  }

  const db = getDb();
  db.select({
    id: users.id,
    email: users.email,
    role: users.role,
    isActive: users.isActive,
    householdOwnerId: households.ownerUserId,
  })
    .from(users)
    .leftJoin(householdMembers, eq(householdMembers.userId, users.id))
    .leftJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(users.id, payload.sub))
    .limit(1)
    .then((rows) => {
      const record = rows[0];
      if (!record) {
        res.status(401).json({ error: 'UNAUTHORIZED', message: 'User session no longer exists' });
        return;
      }
      if (!record.isActive) {
        res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'This account has been disabled' });
        return;
      }

      const authReq = req as AuthenticatedRequest;
      authReq.userId = record.id;
      authReq.userEmail = record.email;
      authReq.userRole = record.role === 'admin' ? 'admin' : 'user';
      authReq.dataOwnerId = record.householdOwnerId ?? record.id;
      next();
    })
    .catch(next);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (authReq.userRole !== 'admin') {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Administrator permissions are required for this action',
    });
    return;
  }
  next();
}

/**
 * Returns the shared household owner's user ID (or the user's own ID if solo),
 * scoping all grow tables seamlessly for both solo and shared household grows.
 */
export function getAuthUserId(req: Request): string {
  return (req as AuthenticatedRequest).dataOwnerId;
}

/**
 * Returns the actual logged-in user's ID (for profile, password, sessions, and admin audit).
 */
export function getActorUserId(req: Request): string {
  return (req as AuthenticatedRequest).userId;
}
