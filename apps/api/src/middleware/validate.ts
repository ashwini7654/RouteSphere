import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { sendError } from '../lib/envelope';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        issue: issue.message,
      }));
      sendError(res, 400, 'VALIDATION_ERROR', 'Request body validation failed.', details);
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'query',
        issue: issue.message,
      }));
      sendError(res, 400, 'VALIDATION_ERROR', 'Query parameter validation failed.', details);
      return;
    }
    res.locals.query = parsed.data;
    next();
  };
}
