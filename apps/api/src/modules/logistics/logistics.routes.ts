import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@routesphere/shared';
import { AppError, sendSuccess } from '../../lib/envelope';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { store } from '../../repositories/store';
import {
  createAssignmentSchema,
  createDeliveryProofSchema,
  createDriverSchema,
  createMaintenanceSchema,
  createRouteSchema,
  createTrackingEventSchema,
  createVehicleSchema,
  updateAssignmentSchema,
  updateMaintenanceSchema,
  updateVehicleSchema,
} from './logistics.schemas';

function findOrThrow<T extends { id: string }>(
  collection: T[],
  id: string,
  code: string,
  label: string
): T {
  const item = collection.find((entry) => entry.id === id);
  if (!item) {
    throw new AppError(404, code, `${label} ${id} was not found.`);
  }
  return item;
}

export const vehiclesRouter = Router();
vehiclesRouter.use(requireAuth);
vehiclesRouter.get('/', (_req, res) => sendSuccess(res, 200, store.vehicles));
vehiclesRouter.get('/:id', (req, res, next) => {
  try {
    sendSuccess(
      res,
      200,
      findOrThrow(store.vehicles, String(req.params.id), 'VEHICLE_NOT_FOUND', 'Vehicle')
    );
  } catch (err) {
    next(err);
  }
});
vehiclesRouter.post(
  '/',
  requireRole(UserRole.FLEET_ADMIN, UserRole.DISPATCHER),
  validateBody(createVehicleSchema),
  (req, res) => {
    const vehicle = {
      id: `VEH-${300 + store.vehicles.length + 1}`,
      ...req.body,
    };
    store.vehicles.push(vehicle);
    sendSuccess(res, 201, vehicle);
  }
);
vehiclesRouter.patch(
  '/:id',
  requireRole(UserRole.FLEET_ADMIN, UserRole.DISPATCHER),
  validateBody(updateVehicleSchema),
  (req, res, next) => {
    try {
      const vehicle = findOrThrow(
        store.vehicles,
        String(req.params.id),
        'VEHICLE_NOT_FOUND',
        'Vehicle'
      );
      Object.assign(vehicle, req.body);
      sendSuccess(res, 200, vehicle);
    } catch (err) {
      next(err);
    }
  }
);

export const driversRouter = Router();
driversRouter.use(requireAuth);
driversRouter.get('/', (_req, res) => sendSuccess(res, 200, store.drivers));
driversRouter.get('/:id', (req, res, next) => {
  try {
    sendSuccess(
      res,
      200,
      findOrThrow(store.drivers, String(req.params.id), 'DRIVER_NOT_FOUND', 'Driver')
    );
  } catch (err) {
    next(err);
  }
});
driversRouter.post(
  '/',
  requireRole(UserRole.FLEET_ADMIN, UserRole.DISPATCHER),
  validateBody(createDriverSchema),
  (req, res) => {
    const driver = {
      id: `DRV-${String(store.drivers.length + 1).padStart(2, '0')}`,
      assignedVehicleId: null,
      ...req.body,
    };
    store.drivers.push(driver);
    sendSuccess(res, 201, driver);
  }
);

export const assignmentsRouter = Router();
assignmentsRouter.use(requireAuth);
assignmentsRouter.get('/', (_req, res) => sendSuccess(res, 200, store.assignments));
assignmentsRouter.post(
  '/',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createAssignmentSchema),
  (req, res, next) => {
    try {
      findOrThrow(store.shipments, req.body.shipmentId, 'SHIPMENT_NOT_FOUND', 'Shipment');
      findOrThrow(store.drivers, req.body.driverId, 'DRIVER_NOT_FOUND', 'Driver');
      findOrThrow(store.vehicles, req.body.vehicleId, 'VEHICLE_NOT_FOUND', 'Vehicle');

      const assignment = {
        id: `ASN-${String(store.assignments.length + 1).padStart(2, '0')}`,
        ...req.body,
        status: 'ASSIGNED' as const,
        assignedAt: new Date().toISOString(),
      };
      store.assignments.push(assignment);
      sendSuccess(res, 201, assignment);
    } catch (err) {
      next(err);
    }
  }
);
assignmentsRouter.patch(
  '/:id',
  requireRole(UserRole.DISPATCHER, UserRole.DRIVER, UserRole.FLEET_ADMIN),
  validateBody(updateAssignmentSchema),
  (req, res, next) => {
    try {
      const assignment = findOrThrow(
        store.assignments,
        String(req.params.id),
        'ASSIGNMENT_NOT_FOUND',
        'Assignment'
      );
      assignment.status = req.body.status;
      sendSuccess(res, 200, assignment);
    } catch (err) {
      next(err);
    }
  }
);

export const routesRouter = Router();
routesRouter.use(requireAuth);
routesRouter.get('/', (_req, res) => sendSuccess(res, 200, store.routes));
routesRouter.get('/:id', (req, res, next) => {
  try {
    sendSuccess(
      res,
      200,
      findOrThrow(store.routes, String(req.params.id), 'ROUTE_NOT_FOUND', 'Route')
    );
  } catch (err) {
    next(err);
  }
});
routesRouter.post(
  '/',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createRouteSchema),
  (req, res) => {
    const route = {
      id: req.body.code,
      ...req.body,
      status: 'PLANNED' as const,
    };
    store.routes.push(route);
    sendSuccess(res, 201, route);
  }
);

export const trackingEventsRouter = Router();
trackingEventsRouter.use(requireAuth);
trackingEventsRouter.get('/', (req, res) => {
  const shipmentId = req.query.shipmentId ? String(req.query.shipmentId) : undefined;
  const events = shipmentId
    ? store.trackingEvents.filter((e) => e.shipmentId === shipmentId)
    : store.trackingEvents;
  sendSuccess(res, 200, events);
});
trackingEventsRouter.post(
  '/',
  requireRole(UserRole.DRIVER, UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createTrackingEventSchema),
  (req, res, next) => {
    try {
      findOrThrow(store.shipments, req.body.shipmentId, 'SHIPMENT_NOT_FOUND', 'Shipment');
      const evt = {
        id: `TRK-EVT-${String(store.trackingEvents.length + 1).padStart(2, '0')}`,
        ...req.body,
        recordedAt: req.body.recordedAt || new Date().toISOString(),
      };
      store.trackingEvents.push(evt);
      sendSuccess(res, 201, evt);
    } catch (err) {
      next(err);
    }
  }
);

export const deliveryProofsRouter = Router();
deliveryProofsRouter.use(requireAuth);
deliveryProofsRouter.get('/', (_req, res) => sendSuccess(res, 200, store.deliveryProofs));
deliveryProofsRouter.post(
  '/',
  requireRole(UserRole.DRIVER, UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createDeliveryProofSchema),
  (req, res, next) => {
    try {
      const shipment = findOrThrow(
        store.shipments,
        req.body.shipmentId,
        'SHIPMENT_NOT_FOUND',
        'Shipment'
      );
      const proof = {
        id: `POD-${String(store.deliveryProofs.length + 1).padStart(2, '0')}`,
        ...req.body,
        capturedAt: new Date().toISOString(),
      };
      store.deliveryProofs.push(proof);
      shipment.status = 'DELIVERED';
      shipment.updatedAt = new Date().toISOString();
      sendSuccess(res, 201, proof);
    } catch (err) {
      next(err);
    }
  }
);

export const maintenanceRouter = Router();
maintenanceRouter.use(requireAuth);
maintenanceRouter.get('/', (_req, res) => sendSuccess(res, 200, store.maintenanceRecords));
maintenanceRouter.post(
  '/',
  requireRole(UserRole.FLEET_ADMIN, UserRole.DISPATCHER),
  validateBody(createMaintenanceSchema),
  (req, res, next) => {
    try {
      findOrThrow(store.vehicles, req.body.vehicleId, 'VEHICLE_NOT_FOUND', 'Vehicle');
      const record = {
        id: `MNT-${String(store.maintenanceRecords.length + 1).padStart(2, '0')}`,
        ...req.body,
        status: 'SCHEDULED' as const,
      };
      store.maintenanceRecords.push(record);
      sendSuccess(res, 201, record);
    } catch (err) {
      next(err);
    }
  }
);
maintenanceRouter.patch(
  '/:id',
  requireRole(UserRole.FLEET_ADMIN),
  validateBody(updateMaintenanceSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = findOrThrow(
        store.maintenanceRecords,
        String(req.params.id),
        'MAINTENANCE_NOT_FOUND',
        'Maintenance record'
      );
      record.status = req.body.status;
      sendSuccess(res, 200, record);
    } catch (err) {
      next(err);
    }
  }
);
