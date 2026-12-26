import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@routesphere/shared';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  generateShippingLabel,
  geocodeAddress,
  sendNotification,
  verifyAndProcessCarrierWebhook,
} from '../../services/integrations/adapters';

export const integrationsRouter = Router();

const geocodeSchema = z.object({
  address: z.string().trim().min(3, 'Address is required.'),
  simulateRateLimit: z.boolean().optional(),
  simulateTimeout: z.boolean().optional(),
});

const notificationSchema = z.object({
  channel: z.enum(['EMAIL', 'SMS', 'WEBHOOK']),
  recipient: z.string().trim().min(3),
  message: z.string().trim().min(1).max(500),
  simulateFailure: z.boolean().optional(),
});

const labelSchema = z.object({
  shipmentId: z.string().min(1),
  carrier: z.string().optional(),
  idempotencyKey: z.string().min(1),
});

const webhookSchema = z.object({
  eventId: z.string().min(1),
  carrier: z.string().min(1),
  shipmentId: z.string().min(1),
  status: z.string().min(1),
});

integrationsRouter.post(
  '/geocode',
  requireAuth,
  validateBody(geocodeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await geocodeAddress(req.body);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

integrationsRouter.post(
  '/notifications/send',
  requireAuth,
  requireRole(UserRole.DISPATCHER, UserRole.WAREHOUSE_OPERATOR, UserRole.FLEET_ADMIN),
  validateBody(notificationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await sendNotification(req.body);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

integrationsRouter.post(
  '/labels',
  requireAuth,
  requireRole(UserRole.DISPATCHER, UserRole.WAREHOUSE_OPERATOR, UserRole.FLEET_ADMIN),
  validateBody(labelSchema),
  (req: Request, res: Response) => {
    const user = res.locals.user as AuthenticatedUser;
    const result = generateShippingLabel({
      tenantId: user.tenantId,
      ...req.body,
    });
    sendSuccess(res, result.deduplicated ? 200 : 201, result);
  }
);

integrationsRouter.post(
  '/webhooks/carrier',
  validateBody(webhookSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = verifyAndProcessCarrierWebhook({
        signatureHeader: req.header('X-Carrier-Signature'),
        rawPayload: JSON.stringify(req.body),
        eventId: req.body.eventId,
        carrier: req.body.carrier,
        status: req.body.status,
      });
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);
