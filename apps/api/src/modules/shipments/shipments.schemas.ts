import { z } from 'zod';

export const SHIPMENT_STATUSES = [
  'CREATED',
  'STAGED',
  'IN_TRANSIT',
  'DELAYED',
  'DELIVERED',
  'CANCELLED',
] as const;

export const createShipmentSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required.'),
  customerEmail: z.string().trim().email().optional(),
  origin: z.string().trim().min(2, 'Origin is required.'),
  destination: z.string().trim().min(2, 'Destination is required.'),
  priority: z.enum(['STANDARD', 'EXPRESS', 'COLD_CHAIN']).default('STANDARD'),
  weightKg: z.coerce.number().positive('Weight must be positive.'),
  eta: z.string().trim().min(4, 'ETA is required.'),
});

export const updateShipmentSchema = createShipmentSchema.partial();

export const updateShipmentStatusSchema = z.object({
  status: z.enum(SHIPMENT_STATUSES),
});

export const listShipmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(SHIPMENT_STATUSES).optional(),
  priority: z.enum(['STANDARD', 'EXPRESS', 'COLD_CHAIN']).optional(),
  search: z.string().trim().optional(),
});
