import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@routesphere/shared';
import { AppError, sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { store } from '../../repositories/store';
import { pythonServicesClient } from '../../services/clients/python-services.client';
import {
  assertSameTenant,
  getCallerDriverId,
  getDriverAssignedShipmentIds,
  getDriverAssignedVehicleIds,
  sanitizeTrackingEventForRole,
} from '../../services/security/location-privacy';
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

function findOrThrow<T extends { id: string; tenantId: string }>(
  user: AuthenticatedUser,
  collection: T[],
  id: string,
  code: string,
  label: string
): T {
  const item = collection.find((entry) => entry.id === id);
  if (!item) {
    throw new AppError(404, code, `${label} ${id} was not found.`);
  }
  assertSameTenant(user, item.tenantId);
  return item;
}

export const vehiclesRouter = Router();
vehiclesRouter.use(requireAuth);
vehiclesRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(
    res,
    200,
    store.vehicles.filter((v) => v.tenantId === user.tenantId)
  );
});
vehiclesRouter.get('/:id', (req, res, next) => {
  try {
    const user = res.locals.user as AuthenticatedUser;
    sendSuccess(
      res,
      200,
      findOrThrow(user, store.vehicles, String(req.params.id), 'VEHICLE_NOT_FOUND', 'Vehicle')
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
    const user = res.locals.user as AuthenticatedUser;
    const vehicle = {
      id: `VEH-${300 + store.vehicles.length + 1}`,
      tenantId: user.tenantId,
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
      const user = res.locals.user as AuthenticatedUser;
      const vehicle = findOrThrow(
        user,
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
driversRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(
    res,
    200,
    store.drivers.filter((d) => d.tenantId === user.tenantId)
  );
});
driversRouter.get('/:id', (req, res, next) => {
  try {
    const user = res.locals.user as AuthenticatedUser;
    sendSuccess(
      res,
      200,
      findOrThrow(user, store.drivers, String(req.params.id), 'DRIVER_NOT_FOUND', 'Driver')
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
    const user = res.locals.user as AuthenticatedUser;
    const driver = {
      id: `DRV-${String(store.drivers.length + 1).padStart(2, '0')}`,
      tenantId: user.tenantId,
      userId: null,
      assignedVehicleId: null,
      ...req.body,
    };
    store.drivers.push(driver);
    sendSuccess(res, 201, driver);
  }
);

export const assignmentsRouter = Router();
assignmentsRouter.use(requireAuth);
assignmentsRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  let items = store.assignments.filter((a) => a.tenantId === user.tenantId);

  if (user.role === UserRole.DRIVER) {
    const driverId = getCallerDriverId(user);
    items = driverId ? items.filter((a) => a.driverId === driverId) : [];
  } else if (user.role === UserRole.CUSTOMER) {
    items = [];
  }

  sendSuccess(res, 200, items);
});
assignmentsRouter.post(
  '/',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createAssignmentSchema),
  (req, res, next) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      findOrThrow(user, store.shipments, req.body.shipmentId, 'SHIPMENT_NOT_FOUND', 'Shipment');
      findOrThrow(user, store.drivers, req.body.driverId, 'DRIVER_NOT_FOUND', 'Driver');
      findOrThrow(user, store.vehicles, req.body.vehicleId, 'VEHICLE_NOT_FOUND', 'Vehicle');

      const assignment = {
        id: `ASN-${String(store.assignments.length + 1).padStart(2, '0')}`,
        tenantId: user.tenantId,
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
      const user = res.locals.user as AuthenticatedUser;
      const assignment = findOrThrow(
        user,
        store.assignments,
        String(req.params.id),
        'ASSIGNMENT_NOT_FOUND',
        'Assignment'
      );

      if (user.role === UserRole.DRIVER) {
        const callerDriverId = getCallerDriverId(user);
        if (!callerDriverId || assignment.driverId !== callerDriverId) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Drivers may only update assignments assigned to them.'
          );
        }
      }

      assignment.status = req.body.status;
      sendSuccess(res, 200, assignment);
    } catch (err) {
      next(err);
    }
  }
);

export const routesRouter = Router();
routesRouter.use(requireAuth);
routesRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(
    res,
    200,
    store.routes.filter((r) => r.tenantId === user.tenantId)
  );
});
routesRouter.get('/:id', (req, res, next) => {
  try {
    const user = res.locals.user as AuthenticatedUser;
    sendSuccess(
      res,
      200,
      findOrThrow(user, store.routes, String(req.params.id), 'ROUTE_NOT_FOUND', 'Route')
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
    const user = res.locals.user as AuthenticatedUser;
    const route = {
      id: req.body.code,
      tenantId: user.tenantId,
      ...req.body,
      status: 'PLANNED' as const,
    };
    store.routes.push(route);
    sendSuccess(res, 201, route);
  }
);
routesRouter.post(
  '/optimize',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  async (req, res, next) => {
    try {
      const requestId = res.locals.requestId as string | undefined;
      const result = await pythonServicesClient.optimizeRoute(req.body, requestId);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

export const trackingEventsRouter = Router();
trackingEventsRouter.use(requireAuth);
trackingEventsRouter.get('/shipments/:shipmentId/eta', async (req, res, next) => {
  try {
    const user = res.locals.user as AuthenticatedUser;
    const shipment = findOrThrow(
      user,
      store.shipments,
      String(req.params.shipmentId),
      'SHIPMENT_NOT_FOUND',
      'Shipment'
    );
    const destLat = req.query.destLat ? Number(req.query.destLat) : 37.7749;
    const destLng = req.query.destLng ? Number(req.query.destLng) : -122.4194;
    const requestId = res.locals.requestId as string | undefined;
    const eta = await pythonServicesClient.getShipmentEta(
      shipment.id,
      destLat,
      destLng,
      requestId
    );
    sendSuccess(res, 200, eta);
  } catch (err) {
    next(err);
  }
});
trackingEventsRouter.get('/', (req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  const shipmentId = req.query.shipmentId ? String(req.query.shipmentId) : undefined;

  let events = store.trackingEvents.filter((e) => e.tenantId === user.tenantId);
  if (shipmentId) {
    events = events.filter((e) => e.shipmentId === shipmentId);
  }

  if (user.role === UserRole.DRIVER) {
    const driverId = getCallerDriverId(user);
    const allowedShipments = driverId
      ? getDriverAssignedShipmentIds(user.tenantId, driverId)
      : new Set<string>();
    events = events.filter((e) => allowedShipments.has(e.shipmentId));
  } else if (user.role === UserRole.CUSTOMER) {
    const customerShipmentIds = new Set(
      store.shipments
        .filter(
          (s) =>
            s.tenantId === user.tenantId &&
            s.customerEmail.toLowerCase() === user.email.toLowerCase()
        )
        .map((s) => s.id)
    );
    events = events.filter((e) => customerShipmentIds.has(e.shipmentId));
  }

  sendSuccess(
    res,
    200,
    events.map((e) => sanitizeTrackingEventForRole(e, user.role))
  );
});
trackingEventsRouter.post(
  '/',
  requireRole(UserRole.DRIVER, UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createTrackingEventSchema),
  (req, res, next) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      findOrThrow(user, store.shipments, req.body.shipmentId, 'SHIPMENT_NOT_FOUND', 'Shipment');

      if (user.role === UserRole.DRIVER) {
        const driverId = getCallerDriverId(user);
        const allowedVehicles = driverId
          ? getDriverAssignedVehicleIds(user.tenantId, driverId)
          : new Set<string>();
        if (!allowedVehicles.has(req.body.vehicleId)) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Drivers may only submit telemetry for their assigned vehicle.'
          );
        }
      }

      const evt = {
        id: `TRK-EVT-${String(store.trackingEvents.length + 1).padStart(2, '0')}`,
        tenantId: user.tenantId,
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
deliveryProofsRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(
    res,
    200,
    store.deliveryProofs.filter((p) => p.tenantId === user.tenantId)
  );
});
deliveryProofsRouter.post(
  '/',
  requireRole(UserRole.DRIVER, UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(createDeliveryProofSchema),
  (req, res, next) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const shipment = findOrThrow(
        user,
        store.shipments,
        req.body.shipmentId,
        'SHIPMENT_NOT_FOUND',
        'Shipment'
      );
      const proof = {
        id: `POD-${String(store.deliveryProofs.length + 1).padStart(2, '0')}`,
        tenantId: user.tenantId,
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
maintenanceRouter.get('/', (_req, res) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(
    res,
    200,
    store.maintenanceRecords.filter((m) => m.tenantId === user.tenantId)
  );
});
maintenanceRouter.post(
  '/',
  requireRole(UserRole.FLEET_ADMIN, UserRole.DISPATCHER),
  validateBody(createMaintenanceSchema),
  (req, res, next) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      findOrThrow(user, store.vehicles, req.body.vehicleId, 'VEHICLE_NOT_FOUND', 'Vehicle');
      const record = {
        id: `MNT-${String(store.maintenanceRecords.length + 1).padStart(2, '0')}`,
        tenantId: user.tenantId,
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
      const user = res.locals.user as AuthenticatedUser;
      const record = findOrThrow(
        user,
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
