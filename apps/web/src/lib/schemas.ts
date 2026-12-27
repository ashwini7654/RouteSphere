import { z } from 'zod';
import { UserRole } from '@routesphere/shared';

export const USER_ROLE_VALUES = [
  UserRole.CUSTOMER,
  UserRole.DRIVER,
  UserRole.WAREHOUSE_OPERATOR,
  UserRole.DISPATCHER,
  UserRole.FLEET_ADMIN,
] as const;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.CUSTOMER]: 'Customer',
  [UserRole.DRIVER]: 'Delivery Agent',
  [UserRole.WAREHOUSE_OPERATOR]: 'Warehouse Operator',
  [UserRole.DISPATCHER]: 'Dispatcher',
  [UserRole.FLEET_ADMIN]: 'Admin',
};

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid work or customer email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(8, 'Confirm your password.'),
    role: z.enum(USER_ROLE_VALUES, {
      errorMap: () => ({ message: 'Select a role for your account.' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type SignupFormValues = z.infer<typeof signupSchema>;

export const trackingLookupSchema = z.object({
  trackingId: z
    .string()
    .trim()
    .min(4, 'Tracking ID must be at least 4 characters (e.g., TRK-90421).')
    .regex(/^[A-Za-z0-9-]+$/, 'Tracking ID may only contain letters, numbers, and hyphens.'),
});

export type TrackingLookupValues = z.infer<typeof trackingLookupSchema>;

export const proofOfDeliverySchema = z.object({
  stopId: z.string().min(1, 'Stop ID is required.'),
  recipientName: z.string().trim().min(2, 'Recipient name is required (min 2 characters).'),
  signatureCode: z
    .string()
    .trim()
    .min(3, 'Signature or confirmation code must be at least 3 characters.'),
  condition: z.enum(['INTACT', 'MINOR_DAMAGE', 'REFUSED']),
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters.').optional(),
});

export type ProofOfDeliveryValues = z.infer<typeof proofOfDeliverySchema>;
