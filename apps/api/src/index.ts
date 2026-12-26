import { app } from './app';
import { getConfig } from './config/env';
import { logInfo } from './lib/logger';

const SERVICE_NAME = 'routesphere-api';
const { port } = getConfig();

const server = app.listen(port, () => {
  logInfo('server_started', { service: SERVICE_NAME, port });
});

function shutdown(signal: string): void {
  logInfo('server_shutdown_initiated', { service: SERVICE_NAME, signal });
  server.close(() => {
    logInfo('server_closed', { service: SERVICE_NAME });
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
