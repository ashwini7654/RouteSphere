import { NextFunction, Request, Response } from 'express';
import { AppError, sendError } from '../lib/envelope';
import { logError } from '../lib/logger';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request body.');
    return;
  }

  logError('unhandled_error', {
    requestId: res.locals.requestId,
    errorName: err instanceof Error ? err.name : 'UnknownError',
  });

  sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'An unexpected internal error occurred.'
  );
}
