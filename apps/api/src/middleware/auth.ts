import type { NextFunction, Request, Response } from 'express';
import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../utils/jwt.js';

export interface AuthenticatedRequest extends Request {
  userId: string;
  userEmail: string;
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

  (req as AuthenticatedRequest).userId = payload.sub;
  (req as AuthenticatedRequest).userEmail = payload.email;
  next();
}

export function getAuthUserId(req: Request): string {
  return (req as AuthenticatedRequest).userId;
}
