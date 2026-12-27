import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@routesphere/shared';
import { shipmentRepository } from '../../db/shipment-repository';
import { sendSuccess } from '../../lib/envelope';
import { getCallerDriverId, getDriverAssignedShipmentIds } from '../../services/security/location-privacy';
import { AuthenticatedUser, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody, validateQuery } from '../../middleware/validate';
import {
  createShipmentSchema,
  listShipmentsQuerySchema,
  updateShipmentSchema,
  updateShipmentStatusSchema,
} from './shipments.schemas';
import {
  createShipment,
  deleteShipment,
  getShipmentById,
  listShipments,
  transitionShipmentStatus,
  updateShipment,
} from './shipments.service';

export const shipmentsRouter = Router();

shipmentsRouter.use(requireAuth);

shipmentsRouter.get(
  '/',
  validateQuery(listShipmentsQuerySchema),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const query = res.locals.query;
      if (process.env.DATABASE_URL) {
        const driverId = user.role === UserRole.DRIVER ? getCallerDriverId(user) : null;
        const driverShipments = driverId
          ? getDriverAssignedShipmentIds(user.tenantId, driverId)
          : null;
        const { items, pagination } = await shipmentRepository.list(user, query, driverShipments);
        sendSuccess(res, 200, items, pagination);
        return;
      }
      const { items, pagination } = listShipments(user, query);
      sendSuccess(res, 200, items, pagination);
    } catch (err) {
      next(err);
    }
  }
);

shipmentsRouter.get('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthenticatedUser;
    const shipment = getShipmentById(user, String(req.params.id));
    sendSuccess(res, 200, shipment);
  } catch (err) {
    next(err);
  }
});

shipmentsRouter.post(
  '/',
  requireRole(UserRole.DISPATCHER, UserRole.WAREHOUSE_OPERATOR, UserRole.FLEET_ADMIN),
  validateBody(createShipmentSchema),
  (req: Request, res: Response) => {
    const user = res.locals.user as AuthenticatedUser;
    const created = createShipment(user, req.body);
    sendSuccess(res, 201, created);
  }
);

shipmentsRouter.patch(
  '/:id',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(updateShipmentSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const updated = updateShipment(user, String(req.params.id), req.body);
      sendSuccess(res, 200, updated);
    } catch (err) {
      next(err);
    }
  }
);

shipmentsRouter.patch(
  '/:id/status',
  requireRole(
    UserRole.DISPATCHER,
    UserRole.DRIVER,
    UserRole.WAREHOUSE_OPERATOR,
    UserRole.FLEET_ADMIN
  ),
  validateBody(updateShipmentStatusSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const updated = transitionShipmentStatus(
        user,
        String(req.params.id),
        req.body.status
      );
      sendSuccess(res, 200, updated);
    } catch (err) {
      next(err);
    }
  }
);

shipmentsRouter.delete(
  '/:id',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      deleteShipment(user, String(req.params.id));
      sendSuccess(res, 200, { deleted: true, id: req.params.id });
    } catch (err) {
      next(err);
    }
  }
);
