import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@routesphere/shared';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  assignShipmentWithLock,
  listFailedJobs,
  processDispatchEvent,
  retryFailedJob,
  scanDelayedShipments,
  transitionDispatchStatus,
} from '../../services/dispatch/engine';

export const dispatchRouter = Router();
dispatchRouter.use(requireAuth);

const assignSchema = z.object({
  shipmentId: z.string().min(1),
  driverId: z.string().min(1),
  vehicleId: z.string().min(1),
  expectedVersion: z.number().int().positive().optional(),
});

const transitionSchema = z.object({
  status: z.enum([
    'CREATED',
    'STAGED',
    'ASSIGNED',
    'PICKED_UP',
    'IN_TRANSIT',
    'DELAYED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
    'FAILED',
  ]),
});

const scanDelaysSchema = z.object({
  referenceTimeIso: z.string().optional(),
});

const eventSchema = z.object({
  idempotencyKey: z.string().min(1),
  eventType: z.enum([
    'SHIPMENT_DELAYED',
    'DISPATCH_ASSIGNED',
    'STATUS_CHANGED',
    'SIMULATED_SYNC',
  ]),
  shipmentId: z.string().min(1),
  payload: z.record(z.unknown()).optional(),
  simulateFailure: z.boolean().optional(),
});

dispatchRouter.post(
  '/assign',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(assignSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = assignShipmentWithLock(user, req.body);
      sendSuccess(res, 201, result);
    } catch (err) {
      next(err);
    }
  }
);

dispatchRouter.post(
  '/shipments/:id/transition',
  requireRole(UserRole.DISPATCHER, UserRole.DRIVER, UserRole.FLEET_ADMIN),
  validateBody(transitionSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = transitionDispatchStatus(
        user,
        String(req.params.id),
        req.body.status
      );
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

dispatchRouter.post(
  '/scan-delays',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(scanDelaysSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await scanDelayedShipments(user, req.body.referenceTimeIso);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

dispatchRouter.post(
  '/events',
  requireRole(UserRole.DISPATCHER, UserRole.DRIVER, UserRole.FLEET_ADMIN),
  validateBody(eventSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await processDispatchEvent(user, req.body);
      sendSuccess(res, result.status === 'DEAD_LETTERED' ? 202 : 200, result);
    } catch (err) {
      next(err);
    }
  }
);

dispatchRouter.get(
  '/failed-jobs',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  (_req: Request, res: Response) => {
    const user = res.locals.user as AuthenticatedUser;
    sendSuccess(res, 200, listFailedJobs(user));
  }
);

dispatchRouter.post(
  '/failed-jobs/:id/retry',
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await retryFailedJob(user, String(req.params.id));
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);
