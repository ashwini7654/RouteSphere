import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@routesphere/shared';
import { sendSuccess } from '../../lib/envelope';
import { requireAuth, requireRole } from '../../middleware/auth';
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
  (_req: Request, res: Response) => {
    const query = res.locals.query;
    const { items, pagination } = listShipments(query);
    sendSuccess(res, 200, items, pagination);
  }
);

shipmentsRouter.get('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const shipment = getShipmentById(String(req.params.id));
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
    const created = createShipment(req.body);
    sendSuccess(res, 201, created);
  }
);

shipmentsRouter.patch(
  '/:id',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(updateShipmentSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = updateShipment(String(req.params.id), req.body);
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
      const updated = transitionShipmentStatus(String(req.params.id), req.body.status);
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
      deleteShipment(String(req.params.id));
      sendSuccess(res, 200, { deleted: true, id: req.params.id });
    } catch (err) {
      next(err);
    }
  }
);
