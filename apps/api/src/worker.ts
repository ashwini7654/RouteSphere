import { logError, logInfo, logWarn } from './lib/logger';
import { dispatchQueueService } from './services/queue/dispatch-queue';

async function startWorker() {
  if (!dispatchQueueService.isRedisConfigured()) {
    logWarn('worker_redis_unconfigured', {
      message: 'REDIS_URL is not set; worker idling in standby mode.',
    });
    return;
  }

  const worker = dispatchQueueService.createWorker();
  if (!worker) {
    logError('worker_init_failed', { message: 'Could not initialize BullMQ worker.' });
    process.exit(1);
  }

  worker.on('completed', (job) => {
    logInfo('worker_job_completed', { jobId: job.id, name: job.name });
  });

  worker.on('failed', (job, err) => {
    logError('worker_job_failed', {
      jobId: job?.id,
      name: job?.name,
      error: err.message,
    });
  });

  const shutdown = async () => {
    logInfo('worker_shutdown_initiated', {});
    await worker.close();
    await dispatchQueueService.close();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  logInfo('worker_started', { queue: 'routesphere-dispatch-events' });
}

startWorker().catch((err) => {
  logError('worker_fatal_error', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
