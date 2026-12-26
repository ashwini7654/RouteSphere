import { z } from 'zod';
import { UserRole } from '@routesphere/shared';

const USER_ROLES = [
  UserRole.DISPATCHER,
  UserRole.DRIVER,
  UserRole.WAREHOUSE_OPERATOR,
  UserRole.CUSTOMER,
  UserRole.FLEET_ADMIN,
] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.'),
  email: z.string().trim().email('Valid email address is required.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  role: z.enum(USER_ROLES).default(UserRole.CUSTOMER),
  tenantId: z.string().trim().min(2).default('tenant-alpha'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  password: z.string().min(1, 'Password is required.'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required.'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});
