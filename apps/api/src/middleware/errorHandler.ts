import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, getMySqlErrorCode } from '../utils/errors.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: err.flatten(),
    });
    return;
  }

  const mysqlCode = getMySqlErrorCode(err);
  if (mysqlCode === 'ER_DUP_ENTRY') {
    res.status(409).json({
      error: 'CONFLICT',
      message: 'A record with this unique value already exists',
    });
    return;
  }

  if (mysqlCode === 'ER_ROW_IS_REFERENCED_2') {
    res.status(409).json({
      error: 'LINEAGE_PROTECTED',
      message: 'Cannot delete record while dependent records or descendant clones reference it',
    });
    return;
  }

  if (mysqlCode === 'ER_NO_REFERENCED_ROW_2') {
    res.status(400).json({
      error: 'INVALID_REFERENCE',
      message: 'Referenced parent entity does not exist',
    });
    return;
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred',
  });
}
