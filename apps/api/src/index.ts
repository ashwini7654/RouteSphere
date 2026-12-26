import crypto from 'node:crypto';
import express, { Request, Response } from 'express';
import { ApiSuccessResponse } from '@routesphere/shared';

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const SERVICE_NAME = 'routesphere-api';

app.use(express.json());

interface HealthStatus {
  status: 'ok';
  service: string;
  uptimeSeconds: number;
}

interface ReadinessStatus {
  status: 'ready' | 'degraded';
  service: string;
  checks: {
    process: 'ok';
  };
}

function buildSuccessEnvelope<T>(data: T): ApiSuccessResponse<T> {
  return {
    success: true,
    data,
    meta: {
      requestId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      version: 'v1',
    },
  };
}

/**
 * Liveness probe: confirms the Express process is running and accepting HTTP requests.
 */
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json(
    buildSuccessEnvelope<HealthStatus>({
      status: 'ok',
      service: SERVICE_NAME,
      uptimeSeconds: Math.floor(process.uptime()),
    })
  );
});

/**
 * Readiness probe: confirms the service is ready to handle traffic.
 * Downstream dependency checks (PostgreSQL, Redis) will be wired here as modules are added.
 */
app.get('/ready', (_req: Request, res: Response) => {
  res.status(200).json(
    buildSuccessEnvelope<ReadinessStatus>({
      status: 'ready',
      service: SERVICE_NAME,
      checks: {
        process: 'ok',
      },
    })
  );
});

const server = app.listen(PORT, () => {
  console.log(`[${SERVICE_NAME}] listening on port ${PORT}`);
});

function shutdown(signal: string): void {
  console.log(`[${SERVICE_NAME}] received ${signal}, shutting down gracefully...`);
  server.close(() => {
    console.log(`[${SERVICE_NAME}] HTTP server closed`);
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
