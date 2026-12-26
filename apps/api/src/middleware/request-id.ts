import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { logInfo } from '../lib/logger';
import { metricsCollector } from '../services/metrics/prometheus';

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.header('X-Request-Id');
  const requestId = incoming && incoming.trim() ? incoming.trim() : crypto.randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    metricsCollector.recordHttp(res.statusCode, durationMs);
    logInfo('http_request', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}
