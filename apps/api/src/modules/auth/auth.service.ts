import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { UserRole } from '@routesphere/shared';
import { getConfig } from '../../config/env';
import { AppError } from '../../lib/envelope';
import { store, UserRecord } from '../../repositories/store';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    tenantId: string;
    name: string;
    email: string;
    role: UserRole;
  };
}

function issueTokenPair(user: UserRecord): AuthTokenPair {
  const cfg = getConfig();
  const payload = {
    sub: user.id,
    tenantId: user.tenantId,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  const accessToken = jwt.sign(payload, cfg.jwtSecret, {
    expiresIn: cfg.jwtExpiresIn as SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign(
    { sub: user.id, jti: crypto.randomUUID(), type: 'refresh' },
    cfg.jwtRefreshSecret,
    { expiresIn: cfg.jwtRefreshExpiresIn as SignOptions['expiresIn'] }
  );

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  tenantId?: string;
}): Promise<AuthTokenPair> {
  const existing = store.users.find(
    (u) => u.email.toLowerCase() === input.email.toLowerCase()
  );
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(input.password, 8);
  const newUser: UserRecord = {
    id: `USR-${String(store.users.length + 1).padStart(3, '0')}`,
    tenantId: input.tenantId || 'tenant-alpha',
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    role: input.role,
    createdAt: new Date().toISOString(),
  };
  store.users.push(newUser);
  return issueTokenPair(newUser);
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthTokenPair> {
  const user = store.users.find(
    (u) => u.email.toLowerCase() === input.email.toLowerCase()
  );
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return issueTokenPair(user);
}

export function refreshUserSession(refreshToken: string): AuthTokenPair {
  if (store.revokedRefreshTokens.has(refreshToken)) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Refresh token has been revoked.');
  }

  try {
    const decoded = jwt.verify(
      refreshToken,
      getConfig().jwtRefreshSecret
    ) as { sub: string; type?: string };

    if (decoded.type !== 'refresh') {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token.');
    }

    const user = store.users.find((u) => u.id === decoded.sub);
    if (!user) {
      throw new AppError(401, 'INVALID_TOKEN', 'User account no longer exists.');
    }

    store.revokedRefreshTokens.add(refreshToken);
    return issueTokenPair(user);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token is invalid or expired.');
  }
}

export function logoutUser(refreshToken?: string): void {
  if (refreshToken) {
    store.revokedRefreshTokens.add(refreshToken);
  }
}

export function getUserProfile(userId: string) {
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }
  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}
