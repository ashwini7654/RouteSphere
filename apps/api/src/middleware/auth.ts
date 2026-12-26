import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@routesphere/shared';
import { getConfig } from '../config/env';
import { sendError } from '../lib/envelope';

export interface AuthenticatedUser {
  sub: string;
  tenantId: string;
  email: string;
  name: string;
  role: UserRole;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendError(res, 401, 'UNAUTHORIZED', 'Missing or invalid Bearer token.');
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, getConfig().jwtSecret) as AuthenticatedUser;
    res.locals.user = decoded;
    next();
  } catch {
    sendError(res, 401, 'UNAUTHORIZED', 'Access token is invalid or expired.');
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user as AuthenticatedUser | undefined;
    if (!user) {
      sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      sendError(
        res,
        403,
        'FORBIDDEN',
        `Role ${user.role} is not authorized to perform this action.`
      );
      return;
    }
    next();
  };
}
