import { Response } from 'express';
import {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiMeta,
  ApiSuccessResponse,
} from '@routesphere/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[]
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function buildMeta(
  requestId: string,
  pagination?: ApiMeta['pagination']
): ApiMeta {
  return {
    requestId,
    timestamp: new Date().toISOString(),
    version: 'v1',
    ...(pagination ? { pagination } : {}),
  };
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  data: T,
  pagination?: ApiMeta['pagination']
): void {
  const requestId = res.locals.requestId || 'unknown';
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: buildMeta(requestId, pagination),
  };
  res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: ApiErrorDetail[]
): void {
  const requestId = res.locals.requestId || 'unknown';
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
    },
    meta: buildMeta(requestId),
  };
  res.status(statusCode).json(payload);
}
