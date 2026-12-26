import cors from 'cors';
import express, { Request, Response } from 'express';
import { checkDatabaseHealth } from './db/pool';
import { sendSuccess } from './lib/envelope';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { createRateLimiter } from './middleware/rate-limit';
import { requestIdMiddleware } from './middleware/request-id';
import { agentRouter } from './modules/agent/agent.routes';
import { aiRouter } from './modules/ai/ai.routes';
import { authRouter } from './modules/auth/auth.routes';
import { dispatchRouter } from './modules/dispatch/dispatch.routes';
import { integrationsRouter } from './modules/integrations/integrations.routes';
import { mcpRouter } from './modules/mcp/mcp.routes';
import { metricsCollector } from './services/metrics/prometheus';
import {
  assignmentsRouter,
  deliveryProofsRouter,
  driversRouter,
  maintenanceRouter,
  routesRouter,
  trackingEventsRouter,
  vehiclesRouter,
} from './modules/logistics/logistics.routes';
import { shipmentsRouter } from './modules/shipments/shipments.routes';

const SERVICE_NAME = 'routesphere-api';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(requestIdMiddleware);
  app.use(
    '/api/v1',
    createRateLimiter({
      windowMs: 60_000,
      maxRequests: Number(process.env.API_RATE_LIMIT_MAX) || 300,
      keyPrefix: 'api-v1',
    })
  );

  app.get('/health', (_req: Request, res: Response) => {
    sendSuccess(res, 200, {
      status: 'ok',
      service: SERVICE_NAME,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/ready', async (_req: Request, res: Response) => {
    const databaseStatus = await checkDatabaseHealth();
    sendSuccess(res, 200, {
      status: 'ready',
      service: SERVICE_NAME,
      checks: {
        process: 'ok',
        database: databaseStatus,
      },
    });
  });

  app.get('/metrics', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(metricsCollector.renderPrometheusText());
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/shipments', shipmentsRouter);
  app.use('/api/v1/vehicles', vehiclesRouter);
  app.use('/api/v1/drivers', driversRouter);
  app.use('/api/v1/assignments', assignmentsRouter);
  app.use('/api/v1/routes', routesRouter);
  app.use('/api/v1/tracking-events', trackingEventsRouter);
  app.use('/api/v1/delivery-proofs', deliveryProofsRouter);
  app.use('/api/v1/maintenance', maintenanceRouter);
  app.use('/api/v1/dispatch', dispatchRouter);
  app.use('/api/v1/agent', agentRouter);
  app.use('/api/v1/integrations', integrationsRouter);
  app.use('/api/v1/mcp', mcpRouter);
  app.use('/api/v1/ai', aiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
