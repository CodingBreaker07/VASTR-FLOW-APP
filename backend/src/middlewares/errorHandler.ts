import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly expose: boolean;

  constructor(message: string, statusCode = 400, expose = true) {
    super(message);
    this.statusCode = statusCode;
    this.expose = expose;
  }
}

export const notFoundHandler = (_req: Request, res: Response): void => {
  res.status(404).json({ error: 'Resource not found' });
};

export const errorHandler = (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
  const errorId = crypto.randomUUID().slice(0, 8);
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const isSafeClientMsg = err instanceof AppError && err.expose;

  console.error(`[Error ${errorId}] ${req.method} ${req.originalUrl}`, err);

  res.status(statusCode).json({
    error: isSafeClientMsg ? (err as AppError).message : 'An internal error occurred. Reference: ' + errorId,
    referenceId: errorId,
  });
};
