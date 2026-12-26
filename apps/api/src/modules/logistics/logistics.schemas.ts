import { z } from 'zod';

export const createVehicleSchema = z.object({
  plateNumber: z.string().trim().min(3, 'Plate number is required.'),
  type: z.enum(['VAN', 'BOX_TRUCK', 'REFRIGERATED']),
  capacityKg: z.coerce.number().positive('Capacity must be positive.'),
  status: z.enum(['AVAILABLE', 'ON_ROUTE', 'IN_SERVICE']).default('AVAILABLE'),
});

export const updateVehicleSchema = createVehicleSchema.partial();

export const createDriverSchema = z.object({
  name: z.string().trim().min(2, 'Driver name is required.'),
  licenseNumber: z.string().trim().min(4, 'License number is required.'),
  phone: z.string().trim().min(6, 'Phone number is required.'),
  status: z.enum(['AVAILABLE', 'ON_DUTY', 'OFF_DUTY']).default('AVAILABLE'),
  assignedVehicleId: z.string().nullable().optional(),
});

export const createAssignmentSchema = z.object({
  shipmentId: z.string().min(1, 'Shipment ID is required.'),
  driverId: z.string().min(1, 'Driver ID is required.'),
  vehicleId: z.string().min(1, 'Vehicle ID is required.'),
});

export const updateAssignmentSchema = z.object({
  status: z.enum(['ASSIGNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']),
});

export const createRouteSchema = z.object({
  code: z.string().trim().min(3, 'Route code is required.'),
  vehicleId: z.string().min(1, 'Vehicle ID is required.'),
  driverId: z.string().min(1, 'Driver ID is required.'),
  stops: z.array(z.string().min(1)).min(1, 'At least one stop is required.'),
  estimatedMinutes: z.coerce.number().int().positive(),
});

export const createTrackingEventSchema = z.object({
  shipmentId: z.string().min(1, 'Shipment ID is required.'),
  vehicleId: z.string().min(1, 'Vehicle ID is required.'),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  speedKmh: z.coerce.number().min(0).max(200),
  recordedAt: z.string().optional(),
  statusNote: z.string().trim().min(1).default('Telemetry update'),
});

export const createDeliveryProofSchema = z.object({
  shipmentId: z.string().min(1, 'Shipment ID is required.'),
  driverId: z.string().min(1, 'Driver ID is required.'),
  recipientName: z.string().trim().min(2, 'Recipient name is required.'),
  signatureCode: z.string().trim().min(3, 'Signature code is required.'),
  condition: z.enum(['INTACT', 'MINOR_DAMAGE', 'REFUSED']),
  notes: z.string().trim().max(300).optional(),
});

export const createMaintenanceSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle ID is required.'),
  type: z.enum(['ROUTINE', 'REPAIR', 'INSPECTION']),
  description: z.string().trim().min(4, 'Description is required.'),
  scheduledDate: z.string().min(4, 'Scheduled date is required.'),
});

export const updateMaintenanceSchema = z.object({
  status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED']),
});
